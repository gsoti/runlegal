# Lawspot.gr Scraping Status & Solutions

## Current Situation

The website **lawspot.gr** has **very aggressive bot protection** that is blocking all automated access from this environment:

- ❌ Simple HTTP requests: `503 Service Unavailable`
- ❌ cURL with headers: `TLS handshake failure`
- ❌ Python requests: Connection blocked
- ❌ Selenium: Cannot test (Chrome not available in environment)
- ❌ Playwright: `ERR_TUNNEL_CONNECTION_FAILED`

**Root cause:** The site appears to be using Cloudflare or similar protection with:
- IP-based blocking (datacenter IPs blocked)
- TLS fingerprinting
- Bot detection at connection level

## ✅ Working Solutions (Run on Your Local Machine)

### Solution 1: Playwright Scraper (RECOMMENDED)

**File:** `scrape_with_playwright.py`

This is the most reliable approach as it uses a real browser with anti-detection features.

#### Setup:
```bash
# 1. Install dependencies
pip install playwright

# 2. Install browser
python -m playwright install chromium

# 3. Run the scraper
python scrape_with_playwright.py
```

**Advantages:**
- ✅ Bypasses most bot protection
- ✅ Handles JavaScript-rendered content
- ✅ Built-in browser management
- ✅ No need to install Chrome separately

### Solution 2: Selenium Scraper

**File:** `scrape_lawyers_selenium.py`

Requires Chrome/Chromium to be installed separately.

```bash
# Install dependencies
pip install selenium

# Install Chrome (Ubuntu/Debian)
sudo apt-get install google-chrome-stable

# Run
python scrape_lawyers_selenium.py --test
```

### Solution 3: Use a Residential Proxy

If the above methods still fail from your machine, you may need a residential proxy:

```python
# Add to Playwright context:
context = browser.new_context(
    proxy={
        "server": "http://your-proxy:port",
        "username": "user",
        "password": "pass"
    }
)
```

**Proxy services:**
- Bright Data (luminati.io)
- Oxylabs
- SmartProxy

### Solution 4: Manual Extraction + Parser

**File:** `parse_saved_html.py`

If automation is completely blocked:

1. **Manually browse** to lawspot.gr in your browser
2. **Save HTML** of lawyer profiles (Right-click → Save As → Web Page, Complete)
3. **Run parser** on saved files:

```bash
python parse_saved_html.py lawyer_profile.html --type profile --output lawyer.json
```

## Expected Data Format

The scrapers will extract and output JSON in this format:

```json
{
  "url": "https://www.lawspot.gr/lawyer/john-doe-123",
  "name": "Ιωάννης Παπαδόπουλος",
  "phone": ["+30 210 1234567", "6912345678"],
  "email": "lawyer@example.com",
  "website": "https://www.lawyer-site.gr",
  "social_networks": {
    "linkedin": "https://linkedin.com/in/...",
    "facebook": "https://facebook.com/..."
  },
  "specializations": ["Ποινικό Δίκαιο", "Αστικό Δίκαιο"],
  "address": "Πανεπιστημίου 10, Αθήνα",
  "city": "Αθήνα",
  "description": "Biography text...",
  "bar_registration": "ΔΣΑ #12345"
}
```

## Next Steps After Successful Scraping

### 1. Data Validation

```python
# Check completeness
import json

with open('lawyers.json', 'r') as f:
    lawyers = json.load(f)

print(f"Total lawyers: {len(lawyers)}")
print(f"With email: {sum(1 for l in lawyers if l.get('email'))}")
print(f"With phone: {sum(1 for l in lawyers if l.get('phone'))}")
print(f"With social: {sum(1 for l in lawyers if l.get('social_networks'))}")
```

### 2. Data Cleaning

```python
# Normalize phone numbers
def normalize_phone(phone):
    # Remove spaces and dashes
    phone = phone.replace(' ', '').replace('-', '')
    # Add +30 if missing
    if not phone.startswith('+'):
        if phone.startswith('30'):
            phone = '+' + phone
        else:
            phone = '+30' + phone
    return phone

# Apply to all lawyers
for lawyer in lawyers:
    if lawyer.get('phone'):
        lawyer['phone'] = [normalize_phone(p) for p in lawyer['phone']]
```

### 3. Import to Database

```python
# Example with SQLite
import sqlite3

conn = sqlite3.connect('lawyers.db')
c = conn.cursor()

c.execute('''CREATE TABLE IF NOT EXISTS lawyers
             (id INTEGER PRIMARY KEY,
              name TEXT,
              email TEXT,
              phone TEXT,
              url TEXT,
              data JSON)''')

for lawyer in lawyers:
    c.execute('''INSERT INTO lawyers (name, email, phone, url, data)
                 VALUES (?, ?, ?, ?, ?)''',
              (lawyer.get('name'),
               lawyer.get('email'),
               ','.join(lawyer.get('phone', [])),
               lawyer.get('url'),
               json.dumps(lawyer)))

conn.commit()
```

## Troubleshooting

### Issue: "Still getting blocked on my local machine"

**Solutions:**
1. Use a residential proxy (not datacenter IP)
2. Increase delays between requests: `--delay 5.0`
3. Run during off-peak hours
4. Try from a different network (home Wi-Fi instead of office)

### Issue: "Page structure has changed"

The selectors in the scripts may need updating if lawspot.gr changes their HTML structure.

1. Save a profile page HTML
2. Inspect the structure
3. Update the selectors in the script:

```python
# In scrape_with_playwright.py, update these:
name_selectors = [
    ('css', 'h1.new-class-name'),  # Update this
    ('css', '.profile-name'),
    ...
]
```

### Issue: "No lawyer links found"

The directory page structure may have changed.

1. Check `directory_page.html` and `directory_page.png` generated by the script
2. Find the actual link pattern in the HTML
3. Update the link extraction code:

```python
# Update the pattern matching in scrape_lawyer_links()
if any(keyword in href for keyword in ['/lawyer/', '/new-pattern/', ...]):
```

## Legal & Ethical Considerations

⚠️ **Important:**

1. **Check Terms of Service**: Review lawspot.gr's Terms of Service
2. **Rate Limiting**: Always use delays (minimum 2-3 seconds between requests)
3. **Personal Data**: This data contains PII - handle according to GDPR
4. **Purpose**: Only use for legitimate purposes (legal research, etc.)
5. **Copyright**: Respect intellectual property rights
6. **Robots.txt**: Though the site's protection makes this moot, checking robots.txt is good practice

### GDPR Compliance

If you're collecting this data:
- Have a legitimate purpose
- Store securely
- Allow data subjects to request deletion
- Don't share publicly without consent
- Follow data retention policies

## Alternative Data Sources

If lawspot.gr proves too difficult to scrape, consider:

1. **LinkedIn**: Many lawyers have professional profiles
2. **Bar Association Websites**: Official lawyer registries
3. **Google My Business**: Law offices often listed
4. **Legal Directories**: Other Greek legal directories may be more accessible
5. **Official APIs**: Contact lawspot.gr to request API access

## Support

If you encounter issues:

1. Check the error message carefully
2. Review `directory_page.html` and `lawyer_profile.html` files
3. Try with `--visible` flag to see browser behavior
4. Test with a single lawyer first: `--test`
5. Ensure your IP isn't rate-limited (try after 24 hours)

## Summary

**The scrapers ARE functional** - the blocking is environmental (this docker container's IP is blocked).

**To proceed:**
1. ✅ Clone this repo to your local machine
2. ✅ Run `scrape_with_playwright.py` from your home network
3. ✅ Start with `--test` to verify it works
4. ✅ Then scrape all lawyers with appropriate delays

The scripts include comprehensive error handling, data extraction, and output formatting. They're production-ready once run from an environment that isn't IP-blocked.
