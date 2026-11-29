<p align="center">
  <img src="public/Logo.svg" alt="ChatGlobal logo" width="112">
</p>

<h1 align="center">ChatGlobal </h1>

<p align="center">
  <strong>A real-time global chat room styled like a retro desktop application.</strong>
</p>

<p align="center">
  <a href="https://chatglobal.duckdns.org/"><img alt="Live Demo" src="https://img.shields.io/badge/Live_Demo-chatglobal.duckdns.org-2563eb?style=for-the-badge"></a>
  <a href="https://shahadah-studs.github.io/ChatGlobal/"><img alt="GitHub Pages" src="https://img.shields.io/badge/GitHub_Pages-Shahadah--studs-24292f?style=for-the-badge&logo=github&logoColor=white"></a>
  <a href="https://github.com/Shahadah-studs/ChatGlobal/actions"><img alt="GitHub Actions" src="https://github.com/Shahadah-studs/ChatGlobal/actions/workflows/static.yml/badge.svg"></a>
</p>

---

## Overview

ChatGlobal is a browser-based community chat application built with TypeScript, HTML, and CSS. It combines a nostalgic desktop-style interface with Supabase authentication, PostgreSQL-backed messages, live presence, broadcast events, and profile management.

Users can register or sign in, join the global conversation, mention other users, reply to messages, react with emoji, view profiles, customize their own avatar color, and follow the current online activity. The repository owner receives an in-app administration panel for moderation.

The application is deployed as a static Vite site and can be hosted on GitHub Pages or another static web host.

## Live Deployment

- Primary custom-domain deployment: [https://chatglobal.duckdns.org/](https://chatglobal.duckdns.org/)
- GitHub Pages deployment: [https://shahadah-studs.github.io/ChatGlobal/](https://shahadah-studs.github.io/ChatGlobal/)

The repository includes both a `CNAME` file and a relative Vite base configuration. Confirm the final public URL before configuring authentication redirects.

## Features

### Account Access

- Email and password registration
- Email and password login
- GitHub OAuth
- Discord OAuth
- Supabase-managed sessions
- Automatic profile loading after authentication
- Logout handling

### Real-Time Chat

- Live message insertion through Supabase Postgres changes
- Live message deletion
- Initial message loading
- Paginated loading of older messages
- Duplicate-message suppression
- 350-character outgoing message limit
- 500-character input limit in the interface
- Five-second send cooldown for regular users
- Owner messages are not rate-limited by the send cooldown
- Automatic document-title unread counter while the tab is hidden
- Automatic scroll after new messages

### Social Interaction

- `@username` mention autocomplete
- Clickable mentions and usernames
- Quoted replies with reply context
- Emoji insertion drawer
- Four emoji reaction choices: 🔥, 😂, ❤️, and 👑
- Typing indicators
- Live online-user presence
- Shareable profile URLs
- Profile message counts and joined status
- Chatter rank badges based on message activity
- Deterministic letter avatars
- Locally saved randomized avatar colors

### Chat Themes

ChatGlobal ships with four switchable retro themes:

- Windows 95 Classic
- CRT Phosphor
- 80s Synthwave
- Pocket DMG

The selected theme is saved in browser local storage.

### Moderation

The owner username is configured as `shahadah_studios` in `src/supabase.ts`. An owner account can:

- Open the administration panel
- Purge all messages
- Refresh the user list
- Kick users
- Ban or unban users
- Delete any message
- Delete messages from another user's profile view
- Automatically trim older messages after an owner sends a message

The current owner maintenance logic keeps a rolling batch of stored messages rather than an unlimited history. Client-side moderation must always be backed by Supabase Row Level Security and server-side authorization.

### Message Safety

ChatGlobal applies a built-in client-side profanity filter to outgoing and rendered message text. It normalizes common symbol and number substitutions, repeated letters, and obfuscated forms before censoring blocked words.

The safety filter is a usability feature, not a security boundary. Database policies and server-side validation should perform the authoritative checks.

## Technology Stack

| Technology | Purpose |
|---|---|
| TypeScript | Application logic and Supabase integration |
| HTML | Application structure and chat interface |
| CSS | Retro themes, layout, and responsive presentation |
| Vite | Development server and static production bundling |
| Supabase Auth | Email and OAuth authentication |
| Supabase Database | Profile and message persistence |
| Supabase Realtime | Postgres change feeds, presence, and broadcasts |
| GitHub Pages | Static deployment option |

## Repository Language Composition

- TypeScript: 63.5
- CSS: 25.1
- HTML: 11.4

These values describe the current source composition and are not represented as percentages in this README.

## Project Structure

```text
ChatGlobal/
├── .github/                     # Repository automation and configuration
├── public/
│   ├── 404.html                 # Static fallback page
│   ├── Logo.svg                 # ChatGlobal logo
│   └── mascot.svg               # Duck mascot artwork
├── src/
│   ├── app.ts                   # Authentication, session handling, owner controls
│   ├── avatar.ts                # Avatar gradients, letter avatars, rank badges
│   ├── chat.ts                  # Message state, realtime channels, sending, presence
│   ├── chat2.ts                 # Cooldowns, replies, mention autocomplete, trimming
│   ├── chatSocial.ts            # Typing UI, online users, reactions, mentions
│   ├── chatUI.ts                # Message bubbles, links, replies, delete and reaction UI
│   ├── main.ts                  # Application entry point
│   ├── scrollHelper.ts          # Scroll behavior and loading older messages
│   ├── style.css                # Themes and responsive interface styles
│   ├── supabase.ts              # Supabase client and shared interfaces
│   ├── swearfilter.ts           # Profanity normalization and censoring
│   └── viewer.ts                # Profile modal and profile URL handling
├── CNAME                        # Custom domain configuration
├── index.html                   # Main HTML entry and application markup
├── package.json                 # npm scripts and dependencies
├── tsconfig.json                # Strict TypeScript configuration
└── vite.config.ts               # Relative Vite base configuration
```

## Prerequisites

- Node.js 18 or newer
- npm
- A Supabase project
- A configured Supabase authentication setup

## Local Development

### 1. Clone the repository

```bash
git clone https://github.com/Shahadah-studs/ChatGlobal.git
cd ChatGlobal
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the repository root:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Use the public anon key only. Never expose a Supabase service-role key in Vite environment variables or browser code.

### 4. Start Vite

```bash
npm run dev
```

Vite normally provides a local address such as `http://localhost:5173`.

## Supabase Configuration

### Profiles Table

Create a `profiles` table compatible with the application interface:

| Column | Suggested Type | Purpose |
|---|---|---|
| `id` | `uuid` | Authenticated user ID, matching the Supabase auth user |
| `username` | `text` | Public display name and unique identifier |
| `is_owner` | `boolean` | Optional owner-role flag used by the data model |
| `is_banned` | `boolean` | Prevents a banned profile from sending |
| `kick_count` | `integer` | Incremented when the owner kicks a user |
| `created_at` | `timestamp with time zone` | Profile creation date |

A unique constraint on `username` is recommended. Profile username changes are currently validated in the browser and should also be validated or restricted through database constraints and policies.

### Messages Table

Create a `messages` table compatible with the application interface:

| Column | Suggested Type | Purpose |
|---|---|---|
| `id` | `bigint` | Message primary key |
| `user_id` | `uuid` | ID of the authenticated author |
| `username` | `text` | Author display name |
| `content` | `text` | Message or reply content |
| `created_at` | `timestamp with time zone` | Message creation timestamp |

The application expects descending message IDs or timestamps to support recent and older message loading.

### Realtime

Enable Realtime for:

- `messages`, including insert and delete events
- `profiles`, including profile updates

Presence and broadcast events require a Realtime channel. The client uses the channel name `public:messages` and tracks the `chatglobal-users` presence key.

### Authentication Providers

In the Supabase dashboard:

1. Enable Email authentication.
2. Enable GitHub OAuth if GitHub sign-in is needed.
3. Enable Discord OAuth if Discord sign-in is needed.
4. Register the Supabase OAuth callback URL with each provider.
5. Add the final application URL as an allowed redirect URL.

The OAuth handlers in `src/app.ts` currently use `https://duckdns.org` as `redirectTo`. Update this value to the actual deployment URL before deploying with GitHub OAuth or Discord OAuth.

## Row Level Security

Supabase Row Level Security is essential for production use. Add policies for:

- Users reading public profiles
- Users creating their own profile
- Users updating only their allowed profile fields
- Authenticated users reading messages
- Authenticated users inserting their own messages
- Authors deleting their own messages
- Owners deleting any message or purging the chat
- Owners updating ban and kick fields
- Owners accessing and managing moderation data

Do not rely only on visible owner buttons or browser-side checks. Supabase database policies must enforce the same permissions.

## npm Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Run strict TypeScript checking and create a production build |
| `npm run preview` | Serve the generated build locally for verification |

## Production Build

```bash
npm run build
npm run preview
```

The build is written to `dist/`. Vite is configured with `base: './'`, making the generated assets suitable for relative static hosting locations.

## Deployment

### GitHub Pages

The repository is configured as a static Vite application. A typical deployment flow is:

1. Build the project:

   ```bash
   npm run build
   ```

2. Publish the generated `dist/` directory through GitHub Pages.
3. Keep `CNAME` if the site is intended to use the custom domain.
4. Confirm the custom domain or Pages URL in Supabase authentication redirects.

When routing profile paths such as `/users/username`, static hosts may require a fallback strategy. The application also supports profile targets through query parameters and includes `public/404.html` for a static fallback.

### Custom Domain

The repository currently includes `CNAME`. Verify that the DNS record is owned and managed for the deployment before updating provider configuration.

## Configuration Checklist

Before production use:

- Set `VITE_SUPABASE_URL`.
- Set `VITE_SUPABASE_ANON_KEY`.
- Configure the `profiles` table.
- Configure the `messages` table.
- Enable Supabase Realtime.
- Configure email authentication.
- Configure GitHub and Discord OAuth callbacks if used.
- Update OAuth redirect URLs from `https://duckdns.org`.
- Add strict Row Level Security policies.
- Confirm the owner username and profile mapping.
- Configure moderation restrictions in database policies.
- Configure the final custom domain or Pages URL.

## Security Notes

- Never commit service-role keys or Supabase database passwords.
- Keep environment values out of source control when they are private.
- Treat all client-side role checks as interface hints, not authorization.
- Add database constraints for usernames and moderation fields.
- Configure OAuth redirect allowlists deliberately.
- Validate message length and content in database or Edge Function logic.
- Review profanity filtering behavior before deployment.
- Rotate keys immediately if a secret is exposed.

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a focused feature branch.
3. Make the source or documentation change.
4. Run `npm run build`.
5. Test authentication, realtime, and moderation paths in a development Supabase project.
6. Open a pull request with a clear description and screenshots for interface changes.

## License

No license is currently specified in this repository. Check with the repository owner before copying, modifying, distributing, or deploying substantial portions of the project.

## Repository

- Repository: [Shahadah-studs/ChatGlobal](https://github.com/Shahadah-studs/ChatGlobal)
- Owner: [Shahadah-studs](https://github.com/Shahadah-studs)
