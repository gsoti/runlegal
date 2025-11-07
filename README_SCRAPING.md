# Lawspot.gr Lawyer Scraper

This project contains tools to scrape lawyer contact information from lawspot.gr.

## Problem: Bot Protection

The website `lawspot.gr` uses bot protection (likely Cloudflare) that blocks simple HTTP requests with a 503 error and TLS handshake failure. This means we need to use a real browser to access the site.

## Solutions

### Option 1: Selenium Scraper (Recommended)

**File:** `scrape_lawyers_selenium.py`

This uses Selenium WebDriver with Chrome to bypass bot protection.

#### Requirements:
1. Python 3.7+
2. Google Chrome or Chromium browser
3. Python packages (install with `pip install -r requirements.txt`)

#### Installation:

```bash
# Install Python dependencies
pip install -r requirements.txt

# Install Chrome (Ubuntu/Debian)
wget -q -O - https://dl-ssl.google.com/linux/linux_signing_key.pub | sudo apt-key add -
sudo sh -c 'echo "deb [arch=amd64] http://dl.google.com/linux/chrome/deb/ stable main" >> /etc/apt/sources.list.d/google-chrome.list'
sudo apt-get update
sudo apt-get install -y google-chrome-stable

# Or install Chromium (lighter alternative)
sudo apt-get install -y chromium-browser
```

#### Usage:

```bash
# Test with one lawyer (saves to test_lawyer.json)
python scrape_lawyers_selenium.py --test

# Scrape first 10 lawyers
python scrape_lawyers_selenium.py --max 10 --output lawyers_10.json

# Scrape all lawyers (this may take a while!)
python scrape_lawyers_selenium.py --output all_lawyers.json

# Run with visible browser (for debugging)
python scrape_lawyers_selenium.py --test --visible

# Custom delay between requests (be respectful!)
python scrape_lawyers_selenium.py --delay 3.0
```

### Option 2: Simple Requests Scraper (Currently Blocked)

**File:** `scrape_lawyers.py`

This uses simple HTTP requests but is currently blocked by the site's protection.

```bash
# This will fail with 503 errors due to bot protection
python scrape_lawyers.py --test
```

Keep this file as it may work if:
- The site removes bot protection
- You run it from a different IP
- You use a proxy service

## Output Format

The scrapers output JSON with the following structure:

```json
{
  "url": "https://www.lawspot.gr/lawyer/...",
  "name": "Lawyer Name",
  "title": "Attorney at Law",
  "specializations": ["Criminal Law", "Civil Law"],
  "address": "123 Main Street",
  "city": "Athens",
  "phone": ["+30 210 1234567", "6912345678"],
  "email": "lawyer@example.com",
  "website": "https://lawyer-website.com",
  "social_networks": {
    "linkedin": "https://linkedin.com/in/...",
    "facebook": "https://facebook.com/..."
  },
  "description": "Biography or description...",
  "bar_registration": "Athens Bar Association #12345"
}
```

## Ethical Scraping Guidelines

1. **Respect robots.txt**: Check the site's robots.txt file
2. **Rate limiting**: Use delays between requests (default 2 seconds)
3. **Purpose**: Only use data for legitimate purposes
4. **Privacy**: Respect personal data and GDPR regulations
5. **Terms of Service**: Review lawspot.gr's terms of service

## Troubleshooting

### Issue: "ChromeDriver not found"
**Solution:** Selenium should auto-download ChromeDriver, but if it fails:
```bash
pip install webdriver-manager
```

### Issue: "Chrome binary not found"
**Solution:** Install Chrome or Chromium (see installation section)

### Issue: Still getting 503 errors with Selenium
**Solution:**
- Increase the delay: `--delay 5.0`
- Run with visible browser to see what's happening: `--visible`
- The site might have additional protection - check saved HTML and screenshots

### Issue: No lawyer links found
**Solution:** The page structure may have changed. Check these files for debugging:
- `lawspot_directory.html` - saved HTML of the directory page
- `lawspot_directory.png` - screenshot of the directory page

Then update the CSS selectors in the code to match the actual page structure.

## Manual Alternative

If automated scraping doesn't work, you can:

1. Open the site in a normal browser
2. Save the HTML of lawyer pages manually
3. Use this parser to extract data:

```python
from bs4 import BeautifulSoup
import json

# Read saved HTML
with open('lawyer_page.html', 'r', encoding='utf-8') as f:
    html = f.read()

soup = BeautifulSoup(html, 'html.parser')
# ... extract data using BeautifulSoup ...
```

## Next Steps

After scraping:

1. **Validate data**: Check for completeness and accuracy
2. **Clean data**: Remove duplicates, format phone numbers consistently
3. **Store in database**: Import into your application's database
4. **Update regularly**: Lawyers may update their profiles

## Legal Notice

This scraper is provided for educational purposes. Users are responsible for:
- Complying with lawspot.gr's Terms of Service
- Respecting copyright and intellectual property rights
- Following GDPR and data protection regulations
- Using the data ethically and legally

Always obtain permission when scraping websites for commercial purposes.
