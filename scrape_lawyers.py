#!/usr/bin/env python3
"""
Web scraper for lawspot.gr lawyer directory
Extracts lawyer contact details including email, phone, social networks, etc.
"""

import requests
from bs4 import BeautifulSoup
import json
import time
import re
from typing import Dict, List, Optional
from urllib.parse import urljoin, urlparse
import argparse


class LawspotScraper:
    """Scraper for lawspot.gr lawyer directory"""

    BASE_URL = "https://www.lawspot.gr"
    LAWYERS_URL = "https://www.lawspot.gr/vres-dikigoro"

    def __init__(self, delay: float = 2.0):
        """
        Initialize scraper

        Args:
            delay: Delay between requests in seconds to be respectful
        """
        self.delay = delay
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'el-GR,el;q=0.9,en-US;q=0.8,en;q=0.7',
            'Accept-Encoding': 'gzip, deflate, br',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1'
        })

    def fetch_page(self, url: str, retries: int = 3) -> Optional[str]:
        """
        Fetch a page with retries

        Args:
            url: URL to fetch
            retries: Number of retries on failure

        Returns:
            HTML content or None on failure
        """
        for attempt in range(retries):
            try:
                print(f"Fetching: {url} (attempt {attempt + 1}/{retries})")
                response = self.session.get(url, timeout=30)
                response.raise_for_status()
                return response.text
            except requests.RequestException as e:
                print(f"Error fetching {url}: {e}")
                if attempt < retries - 1:
                    wait_time = 2 ** attempt
                    print(f"Retrying in {wait_time} seconds...")
                    time.sleep(wait_time)
                else:
                    print(f"Failed to fetch {url} after {retries} attempts")
                    return None
        return None

    def extract_email(self, text: str) -> Optional[str]:
        """Extract email address from text"""
        email_pattern = r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b'
        match = re.search(email_pattern, text)
        return match.group(0) if match else None

    def extract_phone(self, text: str) -> List[str]:
        """Extract phone numbers from text"""
        # Greek phone patterns: +30, 210, 6900000000, etc.
        phone_patterns = [
            r'\+30\s*\d{10}',
            r'\+30\s*\d{3}\s*\d{7}',
            r'\b\d{10}\b',
            r'\b\d{3}[\s-]\d{7}\b',
            r'\b\d{4}[\s-]\d{6}\b'
        ]
        phones = []
        for pattern in phone_patterns:
            matches = re.findall(pattern, text)
            phones.extend(matches)
        return list(set(phones))  # Remove duplicates

    def extract_social_links(self, soup: BeautifulSoup) -> Dict[str, str]:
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

    def parse_lawyer_profile(self, url: str) -> Optional[Dict]:
        """
        Parse a single lawyer profile page

        Args:
            url: URL of lawyer profile

        Returns:
            Dictionary with lawyer details or None
        """
        html = self.fetch_page(url)
        if not html:
            return None

        soup = BeautifulSoup(html, 'html.parser')

        # Extract lawyer details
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
            'description': None
        }

        # Try to extract name (common patterns)
        name_selectors = [
            ('h1', {'class': 'lawyer-name'}),
            ('h1', {'class': 'profile-name'}),
            ('h1', {}),
            ('div', {'class': 'lawyer-title'}),
        ]

        for tag, attrs in name_selectors:
            name_elem = soup.find(tag, attrs)
            if name_elem:
                lawyer['name'] = name_elem.get_text(strip=True)
                break

        # Extract all text content for contact info
        page_text = soup.get_text()

        # Extract email
        lawyer['email'] = self.extract_email(page_text)

        # Extract phones
        lawyer['phone'] = self.extract_phone(page_text)

        # Extract social networks
        lawyer['social_networks'] = self.extract_social_links(soup)

        # Try to find specializations
        spec_keywords = ['ειδικότητα', 'ειδίκευση', 'specialization', 'practice area']
        for keyword in spec_keywords:
            spec_section = soup.find(text=re.compile(keyword, re.IGNORECASE))
            if spec_section:
                parent = spec_section.find_parent()
                if parent:
                    specs = parent.find_all('li')
                    lawyer['specializations'] = [s.get_text(strip=True) for s in specs]
                    break

        # Try to find address
        address_keywords = ['διεύθυνση', 'address']
        for keyword in address_keywords:
            addr_elem = soup.find(text=re.compile(keyword, re.IGNORECASE))
            if addr_elem:
                parent = addr_elem.find_parent()
                if parent:
                    lawyer['address'] = parent.get_text(strip=True).replace(keyword, '').strip()
                    break

        # Try to find website
        for link in soup.find_all('a', href=True):
            href = link['href']
            text = link.get_text(strip=True).lower()
            if 'website' in text or 'ιστοσελίδα' in text or (
                href.startswith('http') and
                'lawspot.gr' not in href and
                'facebook.com' not in href and
                'linkedin.com' not in href and
                'twitter.com' not in href
            ):
                lawyer['website'] = href
                break

        # Extract description/bio
        bio_selectors = [
            ('div', {'class': 'biography'}),
            ('div', {'class': 'description'}),
            ('div', {'class': 'about'}),
            ('p', {'class': 'bio'}),
        ]

        for tag, attrs in bio_selectors:
            bio_elem = soup.find(tag, attrs)
            if bio_elem:
                lawyer['description'] = bio_elem.get_text(strip=True)
                break

        return lawyer

    def get_lawyer_links(self, page_html: str) -> List[str]:
        """
        Extract all lawyer profile links from listing page

        Args:
            page_html: HTML content of listing page

        Returns:
            List of lawyer profile URLs
        """
        soup = BeautifulSoup(page_html, 'html.parser')
        links = []

        # Find all links that might be lawyer profiles
        for link in soup.find_all('a', href=True):
            href = link['href']
            # Adjust this pattern based on actual URL structure
            if '/lawyer/' in href or '/dikigoros/' in href or 'profile' in href:
                full_url = urljoin(self.BASE_URL, href)
                if full_url not in links:
                    links.append(full_url)

        return links

    def scrape_all_lawyers(self, max_lawyers: Optional[int] = None) -> List[Dict]:
        """
        Scrape all lawyers from the directory

        Args:
            max_lawyers: Maximum number of lawyers to scrape (None for all)

        Returns:
            List of lawyer dictionaries
        """
        print("Fetching lawyer directory page...")
        html = self.fetch_page(self.LAWYERS_URL)

        if not html:
            print("Failed to fetch directory page")
            return []

        # Get all lawyer profile links
        lawyer_links = self.get_lawyer_links(html)
        print(f"Found {len(lawyer_links)} lawyer profiles")

        if not lawyer_links:
            print("No lawyer links found. The page structure might have changed.")
            print("Saving the HTML for manual inspection...")
            with open('lawspot_page.html', 'w', encoding='utf-8') as f:
                f.write(html)
            print("Saved to lawspot_page.html")
            return []

        if max_lawyers:
            lawyer_links = lawyer_links[:max_lawyers]
            print(f"Limiting to first {max_lawyers} lawyers")

        # Scrape each lawyer profile
        lawyers = []
        for i, link in enumerate(lawyer_links, 1):
            print(f"\nScraping lawyer {i}/{len(lawyer_links)}: {link}")
            lawyer_data = self.parse_lawyer_profile(link)

            if lawyer_data:
                lawyers.append(lawyer_data)
                print(f"  ✓ Extracted: {lawyer_data.get('name', 'Unknown')}")
                if lawyer_data.get('email'):
                    print(f"    Email: {lawyer_data['email']}")
                if lawyer_data.get('phone'):
                    print(f"    Phone: {', '.join(lawyer_data['phone'])}")
            else:
                print(f"  ✗ Failed to extract data")

            # Respectful delay between requests
            if i < len(lawyer_links):
                time.sleep(self.delay)

        return lawyers


def main():
    parser = argparse.ArgumentParser(description='Scrape lawyers from lawspot.gr')
    parser.add_argument('--test', action='store_true',
                       help='Test mode: scrape only one lawyer')
    parser.add_argument('--max', type=int, default=None,
                       help='Maximum number of lawyers to scrape')
    parser.add_argument('--delay', type=float, default=2.0,
                       help='Delay between requests in seconds (default: 2.0)')
    parser.add_argument('--output', type=str, default='lawyers.json',
                       help='Output JSON file (default: lawyers.json)')

    args = parser.parse_args()

    scraper = LawspotScraper(delay=args.delay)

    if args.test:
        print("TEST MODE: Scraping one lawyer profile")
        print("\nFirst, let's fetch the directory page to find a lawyer profile...")
        html = scraper.fetch_page(scraper.LAWYERS_URL)

        if not html:
            print("Failed to fetch directory page")
            return

        # Save page for inspection
        with open('lawspot_directory.html', 'w', encoding='utf-8') as f:
            f.write(html)
        print("Saved directory page to lawspot_directory.html for inspection")

        links = scraper.get_lawyer_links(html)

        if links:
            print(f"\nFound {len(links)} lawyer profiles. Testing with first one...")
            test_url = links[0]
            print(f"Testing URL: {test_url}")

            lawyer = scraper.parse_lawyer_profile(test_url)

            if lawyer:
                print("\n" + "="*50)
                print("EXTRACTED LAWYER DATA:")
                print("="*50)
                print(json.dumps(lawyer, indent=2, ensure_ascii=False))

                # Save to file
                with open('test_lawyer.json', 'w', encoding='utf-8') as f:
                    json.dump(lawyer, f, indent=2, ensure_ascii=False)
                print(f"\nSaved to test_lawyer.json")
            else:
                print("Failed to extract lawyer data")
        else:
            print("No lawyer links found in the directory page")
            print("Check lawspot_directory.html to see the page structure")
    else:
        print("Scraping all lawyers from lawspot.gr")
        max_lawyers = 1 if args.max == 1 else args.max
        lawyers = scraper.scrape_all_lawyers(max_lawyers=max_lawyers)

        print(f"\n{'='*50}")
        print(f"Scraping complete! Total lawyers: {len(lawyers)}")
        print(f"{'='*50}")

        if lawyers:
            # Save to JSON
            with open(args.output, 'w', encoding='utf-8') as f:
                json.dump(lawyers, f, indent=2, ensure_ascii=False)
            print(f"Saved to {args.output}")

            # Print summary
            with_email = sum(1 for l in lawyers if l.get('email'))
            with_phone = sum(1 for l in lawyers if l.get('phone'))
            with_social = sum(1 for l in lawyers if l.get('social_networks'))

            print(f"\nSummary:")
            print(f"  Lawyers with email: {with_email}")
            print(f"  Lawyers with phone: {with_phone}")
            print(f"  Lawyers with social media: {with_social}")
        else:
            print("No lawyers were scraped")


if __name__ == '__main__':
    main()
