#!/usr/bin/env python3
"""
Parse lawyer data from manually saved HTML files
Useful when automated scraping is blocked
"""

from bs4 import BeautifulSoup
import json
import re
from pathlib import Path
import argparse
from typing import Dict, List, Optional


def extract_email(text: str) -> Optional[str]:
    """Extract email address from text"""
    email_pattern = r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b'
    match = re.search(email_pattern, text)
    return match.group(0) if match else None


def extract_phone(text: str) -> List[str]:
    """Extract phone numbers from text"""
    phone_patterns = [
        r'\+30\s*\d{10}',
        r'\+30\s*\d{3}\s*\d{7}',
        r'\b\d{10}\b',
        r'\b\d{3}[\s-]\d{7}\b',
        r'\b\d{4}[\s-]\d{6}\b',
        r'210[\s-]?\d{7}',
        r'211[\s-]?\d{7}',
        r'69\d{8}'
    ]
    phones = []
    for pattern in phone_patterns:
        matches = re.findall(pattern, text)
        phones.extend(matches)
    return list(set(phones))


def extract_social_links(soup: BeautifulSoup) -> Dict[str, str]:
    """Extract social network links"""
    social_networks = {
        'linkedin': 'linkedin.com',
        'facebook': 'facebook.com',
        'twitter': 'twitter.com',
        'instagram': 'instagram.com'
    }

    social_links = {}
    for link in soup.find_all('a', href=True):
        href = link['href']
        for network, domain in social_networks.items():
            if domain in href:
                social_links[network] = href
                break

    return social_links


def parse_lawyer_html(html_content: str, url: str = "unknown") -> Dict:
    """
    Parse lawyer data from HTML content

    Args:
        html_content: HTML string
        url: Original URL (for reference)

    Returns:
        Dictionary with lawyer data
    """
    soup = BeautifulSoup(html_content, 'html.parser')
    page_text = soup.get_text()

    lawyer = {
        'url': url,
        'name': None,
        'title': None,
        'specializations': [],
        'address': None,
        'city': None,
        'phone': [],
        'email': None,
        'website': None,
        'social_networks': {},
        'description': None,
        'bar_registration': None,
        'raw_html_snippet': None
    }

    # Extract name - try h1 first
    h1 = soup.find('h1')
    if h1:
        lawyer['name'] = h1.get_text(strip=True)

    # Extract email
    lawyer['email'] = extract_email(page_text)

    # Extract phones from tel: links
    tel_links = soup.find_all('a', href=re.compile(r'^tel:'))
    for tel_link in tel_links:
        phone = tel_link.get('href', '').replace('tel:', '').strip()
        if phone:
            lawyer['phone'].append(phone)

    # Extract phones from text
    text_phones = extract_phone(page_text)
    for phone in text_phones:
        if phone not in lawyer['phone']:
            lawyer['phone'].append(phone)

    # Extract social networks
    lawyer['social_networks'] = extract_social_links(soup)

    # Extract website
    for link in soup.find_all('a', href=True):
        href = link['href']
        if (href.startswith('http') and
            'lawspot.gr' not in href and
            not any(social in href for social in ['facebook.com', 'linkedin.com', 'twitter.com', 'instagram.com'])):
            lawyer['website'] = href
            break

    # Try to find structured data (schema.org, microdata, etc.)
    schema_data = soup.find('script', type='application/ld+json')
    if schema_data:
        try:
            schema = json.loads(schema_data.string)
            if isinstance(schema, dict):
                lawyer['name'] = schema.get('name', lawyer['name'])
                lawyer['email'] = schema.get('email', lawyer['email'])
                if 'telephone' in schema and schema['telephone'] not in lawyer['phone']:
                    lawyer['phone'].append(schema['telephone'])
                if 'address' in schema:
                    addr = schema['address']
                    if isinstance(addr, dict):
                        lawyer['address'] = addr.get('streetAddress', lawyer['address'])
                        lawyer['city'] = addr.get('addressLocality', lawyer['city'])
                    elif isinstance(addr, str):
                        lawyer['address'] = addr
        except json.JSONDecodeError:
            pass

    # Save a snippet of the HTML for manual review
    # Get first 500 chars of body
    body = soup.find('body')
    if body:
        lawyer['raw_html_snippet'] = str(body)[:500] + '...'

    return lawyer


def parse_directory_html(html_content: str) -> List[str]:
    """
    Extract lawyer profile URLs from directory listing HTML

    Args:
        html_content: HTML string of directory page

    Returns:
        List of lawyer profile URLs
    """
    soup = BeautifulSoup(html_content, 'html.parser')
    links = []

    for link in soup.find_all('a', href=True):
        href = link['href']
        # Adjust these patterns based on actual URL structure
        if any(keyword in href for keyword in ['/lawyer/', '/dikigoros/', '/profile/']):
            # Make absolute URL if needed
            if href.startswith('/'):
                href = 'https://www.lawspot.gr' + href
            if href not in links:
                links.append(href)

    return links


def main():
    parser = argparse.ArgumentParser(description='Parse lawyer data from saved HTML files')
    parser.add_argument('html_file', help='Path to HTML file')
    parser.add_argument('--type', choices=['profile', 'directory'], default='profile',
                       help='Type of HTML: profile (single lawyer) or directory (listing)')
    parser.add_argument('--url', default='unknown',
                       help='Original URL (for reference)')
    parser.add_argument('--output', default='parsed_lawyer.json',
                       help='Output JSON file')

    args = parser.parse_args()

    # Read HTML file
    html_path = Path(args.html_file)
    if not html_path.exists():
        print(f"Error: File not found: {args.html_file}")
        return

    with open(html_path, 'r', encoding='utf-8') as f:
        html_content = f.read()

    if args.type == 'profile':
        # Parse single lawyer profile
        lawyer = parse_lawyer_html(html_content, args.url)

        print("=" * 50)
        print("EXTRACTED LAWYER DATA:")
        print("=" * 50)
        print(json.dumps(lawyer, indent=2, ensure_ascii=False))

        # Save to file
        with open(args.output, 'w', encoding='utf-8') as f:
            json.dump(lawyer, f, indent=2, ensure_ascii=False)
        print(f"\nSaved to {args.output}")

    else:
        # Parse directory listing
        links = parse_directory_html(html_content)

        print("=" * 50)
        print(f"FOUND {len(links)} LAWYER PROFILE LINKS:")
        print("=" * 50)
        for i, link in enumerate(links, 1):
            print(f"{i}. {link}")

        # Save to file
        with open(args.output, 'w', encoding='utf-8') as f:
            json.dump({'links': links, 'count': len(links)}, f, indent=2)
        print(f"\nSaved to {args.output}")


if __name__ == '__main__':
    main()
