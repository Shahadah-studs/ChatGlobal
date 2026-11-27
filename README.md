# ChatGlobal

[![Live Demo](https://img.shields.io/badge/Live_Demo-ChatGlobal-2563eb?style=for-the-badge)](https://shahadah-studs.github.io/ChatGlobal/) [![Deploy ChatGlobal to GitHub Pages](https://github.com/Shahadah-studs/ChatGlobal/actions/workflows/deploy.yml/badge.svg)](https://github.com/Shahadah-studs/ChatGlobal/actions/workflows/deploy.yml)

ChatGlobal is a real-time global chat application with a retro desktop interface. It uses Supabase for authentication, profiles, message storage, presence, and live updates, with a TypeScript and Vite frontend.

## Live Demo

Visit the deployed application: https://shahadah-studs.github.io/ChatGlobal/

## Features

- Email/password authentication and account registration
- GitHub OAuth sign-in
- Real-time message delivery through Supabase Postgres changes
- Live online-user presence
- Typing indicators
- Message replies with quoted context
- `@username` mentions with autocomplete
- Emoji picker and message reactions
- Clickable user avatars and detailed profile popups
- Editable usernames and randomized avatar colors
- Automatic document-title unread notifications
- Message and duplicate-message protection
- Five-second send cooldown for regular users
- Built-in profanity filtering and obfuscation
- Owner-only administration tools
- Ban and kick controls
- Automatic message trimming for the owner
- Four switchable retro themes:
  - Windows 95 Classic
  - CRT Phosphor
  - 80s Synthwave
  - Pocket DMG

## Tech Stack

- **TypeScript** — application logic
- **HTML** — interface structure
- **CSS** — retro themes and responsive layout
- **Vite** — development server and production bundler
- **Supabase** — authentication, database, realtime, and presence
- **GitHub Pages** — static deployment

## Project Structure

```text
ChatGlobal/
├── public/
│   └── Logo.svg                 # Application logo
├── src/
│   ├── app.ts                   # Authentication and owner administration
│   ├── chat.ts                  # Chat state, sending, realtime, and presence
│   ├── chatSocial.ts            # Typing, mentions, presence, and reactions
│   ├── chatUI.ts                # Message rendering and reply UI
│   ├── supabase.ts              # Supabase client and shared types
│   ├── swearfilter.ts           # Message profanity filtering
│   ├── ViewAva.ts               # Avatars and profile modal
│   ├── style.css                # Themes and interface styles
│   └── main.ts                  # Application entry point
├── index.html                   # Main HTML entry
├── vite.config.ts               # Vite configuration
├── tsconfig.json                # Strict TypeScript configuration
├── package.json                 # Scripts and dependencies
└── CNAME                        # GitHub Pages domain configuration
```

## Prerequisites

- Node.js 18 or newer
- npm
- A Supabase project

## Local Development

1. Clone the repository:

```bash
git clone https://github.com/Shahadah-studs/ChatGlobal.git
cd ChatGlobal
```

2. Install dependencies:

```bash
npm install
```

3. Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

4. Start the development server:

```bash
npm run dev
```

Vite will print the local URL, typically `http://localhost:5173`.

## Supabase Setup

Create the following tables before using the application.

### `profiles`

| Column | Type | Purpose |
|---|---|---|
| `id` | `uuid` | Authenticated user ID |
| `username` | `text` | Unique public display name |
| `is_owner` | `boolean` | Owner-role flag |
| `is_banned` | `boolean` | Prevents banned users from posting |
| `kick_count` | `integer` | Incremented when the owner kicks a user |
| `created_at` | `timestamp` | Profile creation time |

### `messages`

| Column | Type | Purpose |
|---|---|---|
| `id` | `bigint` | Message ID |
| `user_id` | `uuid` | Author ID |
| `username` | `text` | Author display name |
| `content` | `text` | Message content |
| `created_at` | `timestamp` | Message creation time |

Enable Supabase Realtime for both tables and configure Row Level Security policies suitable for your account, moderation, and read/write requirements.

### Authentication Providers

In the Supabase dashboard:

1. Enable Email authentication.
2. Enable GitHub OAuth.
3. Add the GitHub OAuth callback URL from Supabase to the GitHub OAuth application.
4. Configure the application redirect URL as needed for your deployment.

Because the repository's GitHub sign-in redirect is currently configured to `https://duckdns.org`, review `src/app.ts` and update it to the intended callback or deployed URL before production use.

## Available Scripts

- `npm run dev` — start the Vite development server
- `npm run build` — type-check with TypeScript and create a production build
- `npm run preview` — locally preview the production build

## Production Build

```bash
npm run build
npm run preview
```

The generated static site is placed in the `dist` directory.

## Deployment

This project is configured for GitHub Pages and uses a relative Vite base path.

Typical deployment steps:

1. Build the project:

```bash
npm run build
```

2. Publish the contents of `dist` to the repository's GitHub Pages branch or workflow.
3. Keep the `CNAME` file in place if the site should use a custom domain.

The current demo is published at:

https://shahadah-studs.github.io/ChatGlobal/

## Moderation

The owner account is defined as `shahadah_studios` in `src/supabase.ts`. Owner access enables:

- Clearing all messages
- Viewing the user list
- Kicking users
- Banning and unbanning users
- Deleting any message
- Automatic trimming of stored messages

Moderation rules should always be reinforced with Supabase Row Level Security. Client-side checks are for interface behavior and should not be the only authorization mechanism.

## Security Notes

- Never commit Supabase service-role keys or secrets.
- The browser should use only the public Supabase anon key.
- Use strict Row Level Security policies for profile and message operations.
- Validate usernames and moderation permissions again on the server or through database policies.
- Update OAuth redirect URLs for the actual deployment domain.

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make and test your changes.
4. Run `npm run build`.
5. Open a pull request.

## License

No license has been specified for this repository. Check with the repository owner before reusing or distributing the code.
