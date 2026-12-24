# Mosque Discovery Platform — Product Concept, Ideas & Flexible Roadmap

> **Note:** This document is a living, flexible blueprint rather than a rigid specification. All features, data fields, technical choices, and workflows are framed as **ideas, options, and recommendations** that can be adjusted, deferred, or expanded as the prototype evolves.

---

## 1. Vision & Core Idea

* **Mission:** Build a self-sustaining, community-led platform for mosque discovery that minimizes initial operational overhead.
* **Core Philosophy:** Leverage volunteer/community-based registration and a trust-based referral network so the platform can grow organically without requiring a large moderation or data-entry team on day one.
* **Primary Focus:** Start lean with the core discovery experience (directory + map) and expand into deeper community engagement tools only after the foundation proves useful.

---

## 2. Version 1: Core Launch (Streamlined MVP Ideas)

To accelerate the launch timeline and keep early prototyping simple, V1 focuses strictly on the essential discovery and onboarding experience.

### 2.1 Core Features

* **Mosque Directory & Search:** A searchable list view allowing users to discover mosques by name, area, or proximity.
* **Interactive Discovery Map:** A map interface displaying pins for each registered mosque, synced with the directory list so users can explore visually.
* **Standardized Mosque Profiles:** Clean, easy-to-read profile cards/pages displaying essential operational information.

### 2.2 Potential Profile Data Fields (Flexible Schema Ideas)

Rather than forcing administrators to fill out long forms, consider separating **must-have basics** from **optional/nice-to-have details**:

* **Essential / Core:**
  * Unique identifier (`id`)
  * Mosque name (`name`)
  * Complete street address (`address`)
  * Geographic coordinates (`latitude`, `longitude`) for map rendering
  * Verification status (`is_verified` or claimed/unclaimed status)
* **Helpful Operational Details (Optional for V1):**
  * Contact phone number (`phone`)
  * Official website or primary social media link (`website`)
  * Prayer time notes / Iqamah schedule info (or a link to where times are managed)
  * Basic accessibility & amenity notes (e.g., parking availability, dedicated women's prayer section, languages supported for Jummah)

### 2.3 Platform Approach: Web-First (with PWA Option)

* **Why Web First:** A website avoids app store review friction, reduces initial overhead, and allows travelers or locals to find a mosque immediately via a browser search without downloading anything.
* **Mobile Experience Idea (PWA):** Configuring the responsive web app as a **Progressive Web App (PWA)** (with a manifest and service worker) allows users to "Add to Home Screen" and get an app-like experience—plus potential offline caching for directory data—while maintaining a single codebase.
* **Native App:** Can remain a future consideration if user demand or device-specific features warrant separate iOS/Android builds later.

---

## 3. Onboarding, Referral & Trust Mechanics

A central pillar of the idea is self-service growth paired with lightweight trust verification.

### 3.1 "Invite a Mosque" (Referral-Driven Onboarding)

* **Workflow Concept:** Existing verified mosque administrators can click an **"Invite a Mosque"** option in their dashboard to generate a unique invitation URL (e.g., `platform.com/invite/<token>`).
* **Trust Benefit:** Because the link comes from an already trusted/verified peer, a new mosque registered through that link can potentially be marked as **verified** automatically (reducing moderation bottlenecks).
* **Flexible Security Ideas for Invite Links:**
  * **Expiration:** An expiration window is optional; if included, a generous duration (e.g., \~30 days) could accommodate busy mosque administrators who may not respond immediately.
  * **Single-Use / Invalidation:** Optionally expire or invalidate a token once a mosque completes registration, or tie it to a specific email address if tighter security is desired.
  * **Frictionless UX:** When an invited admin opens the link, pre-populating any known details can make mobile onboarding faster.

### 3.2 Self-Service Fallback & Moderation

* **Uninvited Submissions:** If a mosque has no local referrer, administrators could still submit a public registration request.
* **Moderation Queue:** Those independent submissions can sit in a pending queue for manual review by platform admins.
* **Alternative Verification Ideas (Optional):** Matching an official mosque email domain, cross-checking a phone number from an official website, or verifying via a photo of the physical location.

### 3.3 Cold-Start & Pilot Launch Ideas

* **Pre-Seeding Baseline Data:** To avoid an empty map in new cities, consider optionally importing basic public directory data for pilot areas and marking those listings as **"Unclaimed"** so local admins can claim and take ownership of them.
* **Outreach Approach:** Once the prototype is ready, initial pilot outreach to mosque administrators can be done respectfully in person or via a formal letter to build trust and gather early feedback.

---

## 4. Product & Community Considerations (Ideas to Explore)

These are broader strategic suggestions to keep in mind as the product matures—not strict V1 blockers:

* **Value Proposition for Admins:** Busy administrators are more likely to register and keep profiles updated if the platform clearly saves them time (e.g., reducing constant phone calls about prayer times or making community reach effortless).
* **Keeping Data Fresh ("Stale Data" Mitigation):** Prayer times and contact details change seasonally. A lightweight **"Suggest an Edit"**, **"Verify Times"**, or **"Report Incorrect Info"** button lets regular attendees help keep listings accurate without overburdening platform admins.
* **Claiming Existing Listings:** A clear **"Claim this Mosque"** button on unclaimed profiles empowers administrators to take control of their digital presence.
* **Situational Filtering (V1.1+):** Beyond "nearest mosque," users often care about specific needs (e.g., `has_womens_section`, `has_parking`, `languages_supported`). Structuring these as simple boolean flags or tags makes future filtering easy.
* **Multi-Language / Localization Readiness:** Because mosque communities are deeply multicultural, keeping UI text decoupled from database content (using localization keys early on) can make it much easier to add languages like Arabic, Urdu, Bengali, Turkish, etc., later on.

---

## 5. Development & Prototyping Strategy

* **AI-First Prototyping ("Vibe Coding"):** Use AI-assisted coding tools (such as Claude Code or Google tools) to rapidly scaffold and iterate on the initial working prototype.
* **Developer Handoff:** Once the core concept and workflows are validated in the prototype, the codebase can be handed over to an experienced developer for hardening, scaling, and long-term maintenance. (AI coding tools can also help generate clean documentation during the prototyping phase.)

### 5.1 Suggested Technical Stack Options (Flexible)

* **Framework:** A modern full-stack web framework (e.g., Next.js or React) paired with a lightweight backend/database service (e.g., Supabase or Firebase).
* **Database Concepts (Draft Schema Ideas):**
  * `mosques` — Core directory data (`id`, `name`, `address`, `latitude`, `longitude`, optional contact/accessibility fields, `is_verified`, `created_at`).
  * `profiles` — Admin/volunteer accounts linked to mosques (`id`, `user_id`, `mosque_id`, `role`).
  * `invites` — Referral tracking (`id`, `inviting_mosque_id`, `unique_token`, `used`, optional `expires_at`).
* **Mapping:** Interactive mapping libraries like **Mapbox GL JS** or **Leaflet**.
* **Scaling Geospatial Queries (Future Consideration):** Standard `latitude`/`longitude` floats are fine for prototyping and small datasets; if the platform scales significantly, enabling a spatial extension like **PostGIS** (on PostgreSQL/Supabase) can make "mosques near me" queries much faster.
* **Offline Resilience:** Service workers can optionally cache basic directory listings and map data for users commuting with spotty mobile connections.

---

## 6. Future Versions & Deferred Ideas (V1.1, V1.2, and Beyond)

To keep V1 fast and focused, the following ideas were intentionally deferred and can be introduced incrementally:

* **V1.1 — Community Events Calendar:** If deemed simple to build or high-priority post-launch, add support for local programs, lectures, Jummah updates, and special holiday schedules.
* **V1.2+ — Q&A, Announcements & Community Feeds:** Interactive discussion boards, mosque announcements, and moderated community Q&A channels.
* **Enhanced Filters & Search:** Tag-based filtering (women's section, parking, languages, accessibility).
* **Admin Analytics:** Basic insights for mosque administrators (e.g., profile views, engagement).
* **Automated Moderation & Scale:** Smarter verification/moderation workflows as self-service volume grows.
* **Native Mobile Wrappers:** Exploring iOS/Android native apps or wrappers if community usage outgrows the PWA.