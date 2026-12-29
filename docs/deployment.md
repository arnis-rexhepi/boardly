# Putting Boardly online

This guide takes Boardly from your computer to a public address. First get it running locally with the [README](../README.md#run-it-on-your-computer).

You need:
- a copy of this repository on GitHub
- a domain name you own, because Clerk and Resend need one for a live app
- accounts at [Vercel](https://vercel.com) (hosting), [Neon](https://neon.com) (database) and Clerk

Liveblocks, UploadThing, Resend and Inngest are optional, as they are locally.

**Only want a demo?** You don't need a domain. Skip step 2, use your Clerk development keys and the free `your-project.vercel.app` address, and leave the optional parts out. Clerk allows up to 100 users this way, and it is not meant for real use. Turn off **Test mode** in Clerk's instance settings first: while it is on, anyone can sign in to an account with a `+clerk_test` address by using a publicly known code.

## 1. Create the database

1. Create a project in Neon and copy its connection string.
2. Create the tables from your computer, with your own connection string in place of the example:

```bash
DATABASE_URL="postgres://user:password@host/database" pnpm db:migrate
```

Run this again whenever an update adds a file to the `drizzle/` folder.

## 2. Create the live version in Clerk

1. In the Clerk dashboard, create a **production** instance and add the DNS records it shows to your domain.
2. Make sure **Organizations** and **Require first and last name** are on there too.
3. To offer Google sign-in, add your own Google credentials. The shared ones only work during development.
4. To let AI agents connect, repeat the [Clerk settings for agents](../README.md#connect-your-ai-agent). They are not copied from development.

## 3. Deploy to Vercel

Import the repository in Vercel, add these settings, and deploy:

| Setting | Value |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Your address, such as `https://boardly.example.com` |
| `DATABASE_URL` | The Neon connection string |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | The keys of the production instance |
| The four `NEXT_PUBLIC_CLERK_…_URL` settings | The same values as in [.env.example](../.env.example) |
| `LIVEBLOCKS_SECRET_KEY` | Optional: live updates and the whiteboard |
| `UPLOADTHING_TOKEN` | Optional: files on cards |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional: emails. Verify your domain in Resend and use an address on it |

Leave `INNGEST_DEV` out. It is only for local work.

In the project's **Functions** settings, pick the region closest to your database and deploy again. Otherwise every page waits for a trip across the ocean.

Then connect your domain to the project in Vercel.

## 4. Connect the webhooks

Webhooks are how other services tell Boardly that something changed. Create one in each dashboard, put its signing secret in Vercel, and deploy again.

| Service | Address | Events | Setting for the secret |
|---|---|---|---|
| Clerk | `https://your-domain/api/webhooks/clerk` | All `user`, `organization`, `organizationMembership` and `organizationInvitation` events | `CLERK_WEBHOOK_SIGNING_SECRET` |
| Liveblocks | `https://your-domain/api/webhooks/liveblocks` | `ydocUpdated` and `storageUpdated` | `LIVEBLOCKS_WEBHOOK_SECRET` |

Without the Clerk webhook, new names and deleted accounts don't reach Boardly.

## 5. Turn on due-date reminders

Install [Inngest's Vercel integration](https://www.inngest.com/docs/deploy/vercel). It adds its two keys to Vercel and finds Boardly's jobs each time you deploy. If Inngest can't reach the app, check whether Vercel's Deployment Protection is blocking it.

## 6. Check that it works

- [ ] Sign up with a new account and create a workspace.
- [ ] Open a board in two browsers as two people, and move a card.
- [ ] Invite someone, and check that the email arrives and the link works.
- [ ] Attach a file to a card.
- [ ] Give a card a due date for tomorrow, and check that the reminder arrives.
- [ ] If you allow AI agents, connect one to `https://your-domain/mcp` and ask it to list your boards.
- [ ] Turn on a public link, open it in a private window, then turn it off again.
