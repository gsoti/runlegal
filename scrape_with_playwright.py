#!/usr/bin/env python3
"""
Quick Playwright scraper for lawspot.gr
"""

from playwright.sync_api import sync_playwright
import json
import re
import time
from typing import Dict, List, Optional


def extract_email(text: str) -> Optional[str]:
    """Extract email from text"""
    match = re.search(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b', text)
    return match.group(0) if match else None


def extract_phones(text: str) -> List[str]:
    """Extract phone numbers"""
    patterns = [
        r'\+30\s*\d{10}',
        r'\+30\s*\d{3}\s*\d{7}',
        r'\b\d{10}\b',
        r'210[\s-]?\d{7}',
        r'211[\s-]?\d{7}',
        r'69\d{8}'
    ]
    phones = []
    for pattern in patterns:
        phones.extend(re.findall(pattern, text))
    return list(set(phones))


def scrape_lawyer_links(page) -> List[str]:
    """Get lawyer profile links from directory"""
    print("First, visiting homepage to establish session...")
    try:
        page.goto("https://www.lawspot.gr/", wait_until="domcontentloaded", timeout=60000)
        time.sleep(3)
        print("Homepage loaded successfully")
    except Exception as e:
        print(f"Error loading homepage: {e}")
        return []

    print("Now loading directory page...")
    try:
        page.goto("https://www.lawspot.gr/vres-dikigoro", wait_until="domcontentloaded", timeout=60000)
        time.sleep(5)
    except Exception as e:
        print(f"Error loading directory: {e}")
        return []

    # Save for debugging
    with open('directory_page.html', 'w', encoding='utf-8') as f:
        f.write(page.content())
    page.screenshot(path='directory_page.png')
    print("Saved directory page HTML and screenshot")

    # Extract links
    links = []
    all_links = page.query_selector_all('a[href]')

    for link in all_links:
        href = link.get_attribute('href')
        if href:
            # Look for lawyer profile patterns
            if any(pattern in href for pattern in ['/lawyer/', '/dikigoros/', '/profile/', '/member/']):
                if href.startswith('/'):
                    href = 'https://www.lawspot.gr' + href
                if href not in links:
                    links.append(href)

    return links


def scrape_lawyer_profile(page, url: str) -> Dict:
    """Scrape single lawyer profile"""
    print(f"\nLoading: {url}")

    try:
        page.goto(url, wait_until="networkidle", timeout=60000)
        time.sleep(2)

        # Get page content
        content = page.content()
        text = page.inner_text('body')

        lawyer = {
            'url': url,
            'name': None,
            'phone': [],
            'email': None,
            'website': None,
            'social_networks': {},
            'description': None
        }

        # Extract name from h1
        try:
            h1 = page.query_selector('h1')
            if h1:
                lawyer['name'] = h1.inner_text().strip()
        except:
            pass

        # Extract email
        lawyer['email'] = extract_email(text)

        # Extract phone numbers
        # First try tel: links
        tel_links = page.query_selector_all('a[href^="tel:"]')
        for tel_link in tel_links:
            tel = tel_link.get_attribute('href').replace('tel:', '').strip()
            if tel:
                lawyer['phone'].append(tel)

        # Also from text
        text_phones = extract_phones(text)
        for phone in text_phones:
            if phone not in lawyer['phone']:
                lawyer['phone'].append(phone)

        # Extract social media
        social_domains = {
            'linkedin': 'linkedin.com',
            'facebook': 'facebook.com',
            'twitter': 'twitter.com',
            'instagram': 'instagram.com'
        }

        all_links = page.query_selector_all('a[href]')
        for link in all_links:
            href = link.get_attribute('href')
            if href:
                for network, domain in social_domains.items():
                    if domain in href and network not in lawyer['social_networks']:
                        lawyer['social_networks'][network] = href

        # Extract website
        for link in all_links:
            href = link.get_attribute('href')
            if href and href.startswith('http'):
                if 'lawspot.gr' not in href and not any(social in href for social in social_domains.values()):
                    lawyer['website'] = href
                    break

        return lawyer

    except Exception as e:
        print(f"Error scraping {url}: {e}")
        return None


def main():
    print("Starting Playwright scraper...")

    with sync_playwright() as p:
        # Launch browser with stealth settings
        browser = p.chromium.launch(
            headless=True,
            args=[
                '--disable-blink-features=AutomationControlled',
                '--no-sandbox',
                '--disable-dev-shm-usage',
                '--disable-web-security',
                '--disable-features=IsolateOrigins,site-per-process'
            ]
        )

        context = browser.new_context(
            viewport={'width': 1920, 'height': 1080},
            user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            locale='el-GR',
            extra_http_headers={
                'Accept-Language': 'el-GR,el;q=0.9,en-US;q=0.8,en;q=0.7',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            }
        )

        # Add script to remove webdriver detection
        context.add_init_script("""
            Object.defineProperty(navigator, 'webdriver', {
                get: () => undefined
            });
        """)

        page = context.new_page()

        try:
            # Get lawyer links
            links = scrape_lawyer_links(page)
            print(f"\nFound {len(links)} lawyer profile links")

            if not links:
                print("No links found! Check directory_page.html and directory_page.png")
                return

            # Print first few links
            print("\nFirst 5 links:")
            for link in links[:5]:
                print(f"  - {link}")

            # Scrape first lawyer as test
            print("\n" + "="*60)
            print("TESTING: Scraping first lawyer profile")
            print("="*60)

            lawyer = scrape_lawyer_profile(page, links[0])

            if lawyer:
                print("\n" + "="*60)
                print("EXTRACTED DATA:")
                print("="*60)
                print(json.dumps(lawyer, indent=2, ensure_ascii=False))

                # Save to file
                with open('test_lawyer.json', 'w', encoding='utf-8') as f:
                    json.dump(lawyer, f, indent=2, ensure_ascii=False)
                print("\nSaved to test_lawyer.json")

                # Save profile page HTML
                page.goto(links[0], wait_until="networkidle")
                with open('lawyer_profile.html', 'w', encoding='utf-8') as f:
                    f.write(page.content())
                print("Saved profile HTML to lawyer_profile.html")

        finally:
            browser.close()


if __name__ == '__main__':
    main()
