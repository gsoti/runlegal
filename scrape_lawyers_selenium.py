#!/usr/bin/env python3
"""
Web scraper for lawspot.gr lawyer directory using Selenium
Handles bot protection by using a real browser
"""

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException, NoSuchElementException
from selenium.webdriver.chrome.options import Options
import json
import time
import re
from typing import Dict, List, Optional
import argparse


class LawspotSeleniumScraper:
    """Scraper for lawspot.gr using Selenium WebDriver"""

    BASE_URL = "https://www.lawspot.gr"
    LAWYERS_URL = "https://www.lawspot.gr/vres-dikigoro"

    def __init__(self, headless: bool = True, delay: float = 2.0):
        """
        Initialize scraper with Selenium

        Args:
            headless: Run browser in headless mode
            delay: Delay between requests in seconds
        """
        self.delay = delay
        self.driver = self._setup_driver(headless)

    def _setup_driver(self, headless: bool = True):
        """Setup Chrome WebDriver with options"""
        chrome_options = Options()

        if headless:
            chrome_options.add_argument('--headless=new')

        # Anti-detection options
        chrome_options.add_argument('--disable-blink-features=AutomationControlled')
        chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
        chrome_options.add_experimental_option('useAutomationExtension', False)
        chrome_options.add_argument('--no-sandbox')
        chrome_options.add_argument('--disable-dev-shm-usage')
        chrome_options.add_argument('--disable-gpu')
        chrome_options.add_argument('--window-size=1920,1080')
        chrome_options.add_argument('--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')
        chrome_options.add_argument('--lang=el-GR')

        driver = webdriver.Chrome(options=chrome_options)

        # Execute CDP command to hide webdriver detection
        driver.execute_cdp_cmd('Network.setUserAgentOverride', {
            "userAgent": 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        })
        driver.execute_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")

        return driver

    def extract_text_by_selectors(self, selectors: List[tuple]) -> Optional[str]:
        """
        Try multiple CSS selectors to find text

        Args:
            selectors: List of (selector_type, selector_value) tuples

        Returns:
            Extracted text or None
        """
        for selector_type, selector_value in selectors:
            try:
                if selector_type == 'css':
                    element = self.driver.find_element(By.CSS_SELECTOR, selector_value)
                elif selector_type == 'xpath':
                    element = self.driver.find_element(By.XPATH, selector_value)
                elif selector_type == 'class':
                    element = self.driver.find_element(By.CLASS_NAME, selector_value)
                elif selector_type == 'id':
                    element = self.driver.find_element(By.ID, selector_value)
                else:
                    continue

                text = element.text.strip()
                if text:
                    return text
            except NoSuchElementException:
                continue
        return None

    def extract_email(self, text: str) -> Optional[str]:
        """Extract email address from text"""
        email_pattern = r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b'
        match = re.search(email_pattern, text)
        return match.group(0) if match else None

    def extract_phone(self, text: str) -> List[str]:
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

    def extract_social_links(self) -> Dict[str, str]:
        """Extract social network links"""
        social_networks = {
            'linkedin': 'linkedin.com',
            'facebook': 'facebook.com',
            'twitter': 'twitter.com',
            'instagram': 'instagram.com'
        }

        social_links = {}
        try:
            links = self.driver.find_elements(By.TAG_NAME, 'a')
            for link in links:
                href = link.get_attribute('href')
                if href:
                    for network, domain in social_networks.items():
                        if domain in href:
                            social_links[network] = href
                            break
        except Exception as e:
            print(f"Error extracting social links: {e}")

        return social_links

    def parse_lawyer_profile(self, url: str) -> Optional[Dict]:
        """
        Parse a single lawyer profile page

        Args:
            url: URL of lawyer profile

        Returns:
            Dictionary with lawyer details or None
        """
        try:
            print(f"Loading: {url}")
            self.driver.get(url)

            # Wait for page to load
            time.sleep(3)

            # Save screenshot for debugging
            # self.driver.save_screenshot(f'lawyer_profile.png')

            # Get page source and text
            page_text = self.driver.find_element(By.TAG_NAME, 'body').text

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
                'bar_registration': None
            }

            # Extract name - try multiple selectors
            name_selectors = [
                ('css', 'h1.lawyer-name'),
                ('css', 'h1.profile-name'),
                ('css', '.profile-header h1'),
                ('css', '.lawyer-info h1'),
                ('xpath', '//h1'),
                ('css', 'h1')
            ]
            lawyer['name'] = self.extract_text_by_selectors(name_selectors)

            # Extract email
            lawyer['email'] = self.extract_email(page_text)

            # Extract all phone numbers in attribute href="tel:..."
            try:
                tel_links = self.driver.find_elements(By.CSS_SELECTOR, 'a[href^="tel:"]')
                for tel_link in tel_links:
                    tel = tel_link.get_attribute('href').replace('tel:', '').strip()
                    if tel and tel not in lawyer['phone']:
                        lawyer['phone'].append(tel)
            except:
                pass

            # Also extract from text
            text_phones = self.extract_phone(page_text)
            for phone in text_phones:
                if phone not in lawyer['phone']:
                    lawyer['phone'].append(phone)

            # Extract social networks
            lawyer['social_networks'] = self.extract_social_links()

            # Extract website
            try:
                web_links = self.driver.find_elements(By.CSS_SELECTOR, 'a[href^="http"]')
                for link in web_links:
                    href = link.get_attribute('href')
                    if href and 'lawspot.gr' not in href and not any(social in href for social in ['facebook.com', 'linkedin.com', 'twitter.com', 'instagram.com']):
                        lawyer['website'] = href
                        break
            except:
                pass

            # Try to extract specific fields
            try:
                # Look for common class names or data attributes
                all_elements = self.driver.find_elements(By.XPATH, '//*[contains(@class, "lawyer") or contains(@class, "profile") or contains(@class, "contact")]')
                for elem in all_elements:
                    text = elem.text
                    if 'Ειδικότητα' in text or 'Specialization' in text:
                        lawyer['specializations'].append(text.split(':')[-1].strip())
                    elif 'Διεύθυνση' in text or 'Address' in text:
                        lawyer['address'] = text.split(':')[-1].strip()
                    elif 'ΔΣΑ' in text or 'Bar' in text:
                        lawyer['bar_registration'] = text.split(':')[-1].strip()
            except:
                pass

            # Get page HTML for further analysis
            page_html = self.driver.page_source

            return lawyer

        except Exception as e:
            print(f"Error parsing profile {url}: {e}")
            return None

    def get_lawyer_links(self) -> List[str]:
        """
        Get all lawyer profile links from the directory page

        Returns:
            List of lawyer profile URLs
        """
        try:
            print(f"Loading directory: {self.LAWYERS_URL}")
            self.driver.get(self.LAWYERS_URL)

            # Wait for page to load
            time.sleep(5)

            # Save page source for debugging
            with open('lawspot_directory.html', 'w', encoding='utf-8') as f:
                f.write(self.driver.page_source)
            print("Saved directory page to lawspot_directory.html")

            # Take screenshot
            self.driver.save_screenshot('lawspot_directory.png')
            print("Saved screenshot to lawspot_directory.png")

            # Try to find lawyer links - adjust selectors based on actual page
            links = []

            # Try different selectors
            selectors = [
                'a[href*="/lawyer/"]',
                'a[href*="/dikigoros/"]',
                'a[href*="/profile/"]',
                '.lawyer-card a',
                '.lawyer-item a',
                '.profile-link',
                'a.lawyer'
            ]

            for selector in selectors:
                try:
                    elements = self.driver.find_elements(By.CSS_SELECTOR, selector)
                    for elem in elements:
                        href = elem.get_attribute('href')
                        if href and href not in links:
                            links.append(href)
                except:
                    continue

            # If no specific selectors worked, get all links and filter
            if not links:
                print("No links found with specific selectors, trying all links...")
                all_links = self.driver.find_elements(By.TAG_NAME, 'a')
                for link in all_links:
                    href = link.get_attribute('href')
                    if href and ('lawyer' in href or 'dikigoros' in href or 'profile' in href):
                        if href not in links:
                            links.append(href)

            return links

        except Exception as e:
            print(f"Error getting lawyer links: {e}")
            return []

    def scrape_all_lawyers(self, max_lawyers: Optional[int] = None) -> List[Dict]:
        """
        Scrape all lawyers from the directory

        Args:
            max_lawyers: Maximum number of lawyers to scrape

        Returns:
            List of lawyer dictionaries
        """
        links = self.get_lawyer_links()
        print(f"Found {len(links)} potential lawyer profiles")

        if not links:
            print("No lawyer links found!")
            return []

        if max_lawyers:
            links = links[:max_lawyers]

        lawyers = []
        for i, link in enumerate(links, 1):
            print(f"\n[{i}/{len(links)}] Scraping: {link}")
            lawyer = self.parse_lawyer_profile(link)

            if lawyer:
                lawyers.append(lawyer)
                print(f"  ✓ {lawyer.get('name', 'Unknown')}")
                if lawyer.get('email'):
                    print(f"    📧 {lawyer['email']}")
                if lawyer.get('phone'):
                    print(f"    📞 {', '.join(lawyer['phone'])}")

            time.sleep(self.delay)

        return lawyers

    def close(self):
        """Close the browser"""
        if self.driver:
            self.driver.quit()


def main():
    parser = argparse.ArgumentParser(description='Scrape lawyers from lawspot.gr using Selenium')
    parser.add_argument('--test', action='store_true',
                       help='Test mode: scrape only one lawyer')
    parser.add_argument('--max', type=int, default=None,
                       help='Maximum number of lawyers to scrape')
    parser.add_argument('--delay', type=float, default=2.0,
                       help='Delay between requests in seconds')
    parser.add_argument('--output', type=str, default='lawyers.json',
                       help='Output JSON file')
    parser.add_argument('--visible', action='store_true',
                       help='Run browser in visible mode (not headless)')

    args = parser.parse_args()

    scraper = LawspotSeleniumScraper(headless=not args.visible, delay=args.delay)

    try:
        if args.test:
            print("=" * 50)
            print("TEST MODE: Scraping one lawyer")
            print("=" * 50)

            links = scraper.get_lawyer_links()

            if links:
                print(f"\nFound {len(links)} links. Testing with first one...")
                lawyer = scraper.parse_lawyer_profile(links[0])

                if lawyer:
                    print("\n" + "=" * 50)
                    print("EXTRACTED DATA:")
                    print("=" * 50)
                    print(json.dumps(lawyer, indent=2, ensure_ascii=False))

                    with open('test_lawyer.json', 'w', encoding='utf-8') as f:
                        json.dump(lawyer, f, indent=2, ensure_ascii=False)
                    print("\nSaved to test_lawyer.json")
            else:
                print("No lawyer links found. Check lawspot_directory.html and lawspot_directory.png")

        else:
            print("Scraping lawyers from lawspot.gr...")
            lawyers = scraper.scrape_all_lawyers(max_lawyers=args.max)

            print(f"\n{'=' * 50}")
            print(f"Complete! Scraped {len(lawyers)} lawyers")
            print(f"{'=' * 50}")

            if lawyers:
                with open(args.output, 'w', encoding='utf-8') as f:
                    json.dump(lawyers, f, indent=2, ensure_ascii=False)
                print(f"Saved to {args.output}")

                # Summary
                with_email = sum(1 for l in lawyers if l.get('email'))
                with_phone = sum(1 for l in lawyers if l.get('phone'))
                with_social = sum(1 for l in lawyers if l.get('social_networks'))

                print(f"\nSummary:")
                print(f"  📧 With email: {with_email}")
                print(f"  📞 With phone: {with_phone}")
                print(f"  🌐 With social media: {with_social}")

    finally:
        scraper.close()


if __name__ == '__main__':
    main()
