# NagarBook — Google Play Store Upload Kit (Simple Guide)

Everything technical is already prepared in this folder. Copy-paste the text below directly into Google Play Console when you upload.

---

## 1. Ready-Made Files in This Project
- **App Icon (512×512 PNG):** `playstore-assets/icon-512.png`
- **Feature Graphic (1024×500 PNG):** `playstore-assets/feature-graphic.png`
- **Privacy Policy Page:** `public/privacy.html` (available at `https://YOUR-DOMAIN/privacy`)
- **Account Deletion Page:** `public/delete-account.html` (available at `https://YOUR-DOMAIN/delete-account`)
- **In-App Account Deletion:** Account tab → **Delete My Account** (`DELETE /api/auth/me`)
- **In-App Report Button:** Contact details popup → **Report inaccurate or abusive listing** (`POST /api/reports`)
- **Cloud Hosting Files:** `Dockerfile`, `.dockerignore`, `render.yaml`
- **Android Packaging Configs:** `twa-manifest.json`, `capacitor.config.json`, `public/.well-known/assetlinks.json`

---

## 2. Copy-Paste Store Listing Text

**App Name (max 30 chars):**
```
NagarBook - Local Contacts
```

**Short Description (max 80 chars):**
```
Save plumbers, electricians & local services city-wise with reviews & phone no.
```

**Full Description:**
```
NagarBook helps you save and find trusted local service providers in your city or town — all in one simple directory.

What you can do with NagarBook:
• Browse essential services city & town-wise: Plumbers, Electricians, Carpenters, AC & Appliance Repair, Painters, Mechanics, Doctors/Clinics, Tutors, Key Makers, and Emergency contacts.
• View full contact details: Primary & alternate phone numbers, WhatsApp, shop address, landmark, pincode, working hours, experience, visit charges, and languages spoken.
• Read & post past reviews: See ratings and real experiences from people in your area before calling.
• One-tap actions: Call directly, open WhatsApp, copy phone numbers, or bookmark favorites to your Saved tab.
• Add your own city/town and listings: Sign in to save useful contacts for your neighborhood, edit your own listings, or report inaccurate/abusive entries.
```

**Category:** House & Home (or Lifestyle / Utilities)
**Tags:** Local directory, Plumber, Electrician, Services

---

## 3. Data Safety & Content Rating Quick Answers
- **Collects personal info?** Yes — Name, Email address, optional Phone number (for account creation & login).
- **Collects user-generated content?** Yes — Listings and Reviews submitted by users.
- **Data encrypted in transit?** Yes (HTTPS once hosted online).
- **Can users delete their account?** Yes — in-app (**Account → Delete My Account**) and via `https://YOUR-DOMAIN/delete-account`.
- **Sell data to third parties / ads?** No.
- **Before publishing:** Replace `support@nagarbook.in` in `public/privacy.html` and `public/delete-account.html` with your real support email.

---

## 4. The Only 4 Steps YOU Need to Do (Cannot Be Automated)
1. **Host this folder online** (free option: upload to GitHub → connect on **render.com** using the included `render.yaml` / `Dockerfile` to get a free `https://...onrender.com` URL).
   - *Tip:* Update the domain placeholder inside `twa-manifest.json` and `public/.well-known/assetlinks.json` once you get your live HTTPS URL.
2. **Generate the Android `.aab` file** using **pwabuilder.com**:
   - Paste your live `https://...` URL → click **Package for Stores → Android → Download**.
   - PWABuilder builds the signed `.aab` bundle (API 36 ready) with zero coding.
3. **Create a Google Play Console account** (`play.google.com/console`):
   - Pay the one-time **\$25 USD (~₹2,100)** fee and verify your ID.
   - Upload the `.aab` file, the two images from `playstore-assets/`, and paste the descriptions & URLs above.
4. **Complete Closed Testing** (for new personal accounts):
   - Share the Play Store Closed Testing link with **12 friends/family** who use Android phones.
   - They must keep the test opt-in active for **14 consecutive days**, then tap **Apply for Production**.
