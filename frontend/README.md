# SportsDataverse web application

Start with the [root setup and verification commands](../README.md#local-development).
The environment template is [.env.example](.env.example). Keep secrets out of
`NEXT_PUBLIC_*` variables, which are bundled for browsers.

## Where to work

| Area | Source | Setup |
| --- | --- | --- |
| Public site | `app/(site)`, `components/site`, `posts`, `snippets`, `static_pages` | MDX lives in this repository |
| Package and project management | `app/api/packages`, `app/api/projects` | [MongoDB and GitHub login](SETUP-packages-auth.md) |
| Membership and surveys | `lib/join.ts`, `lib/people.ts`, `lib/survey.ts` | [Community services](SETUP-community.md) |
| Analytics | `app/(platform)`, `components/platform`, `lib/platform` | [Platform setup](SETUP-platform.md) |
| Blog views | `app/api/views`, `lib/supabase.ts` | [Supabase schema](supabase/schema.sql) |

Public package reads must apply `PUBLIC_PACKAGE_FILTER`. Reads returning documents
also need `PUBLIC_PACKAGE_PROJECTION`. Legacy entries can be public even when
`published` is false. Only the member review page may list unapproved submissions.
Run `npm run test:lib` after changing these queries.

## Deploying the view counter

The old client writes an absolute count. A late write from it can overwrite
an increment that the new client has already acknowledged. There is no event
log to recover such a loss. Use this sequence for every deployment sharing
the same Supabase project, including previews.

1. Pause POST requests to `/api/views/:slug` at ingress and stop any other
   view writers. Wait for in-flight writes and retries to finish. Leave reads on.
2. Confirm that the server uses a server-only service-role key. Apply
   [schema.sql](supabase/schema.sql) as the database owner. The transaction
   retires the old anonymous write policies and grants, installs
   `increment_view(text)` and verifies effective permissions. If it fails,
   investigate inherited grants before retrying. No backfill is needed.
3. Deploy all writers. Route traffic away from older versions and disable old
   preview writers. With public writes still paused, check that a controlled
   request for a published slug returns 204 and increments the count once.
   A missing RPC or insufficient privileges returns 500.
4. Reopen POSTs only after all active writers use the RPC. If writes cannot
   be drained, defer the rollout.

For rollback, pause and drain writes again before switching any version.
Keep the RPC, service key and restricted grants. Prefer rolling back the UI
while retaining the atomic writer. If restoring the legacy writer is unavoidable,
retire all RPC writers first. Verify that the deployment taking traffic has
the server-only service-role key. An older deployment using the anonymous key
can still read counts but cannot write them. Redeploy it with the service-role
key if necessary. With public writes still paused, send a controlled POST to
that deployment for a published slug and confirm the stored count increases
by exactly one before reopening writes. If the check fails, keep writes paused.
The old counter can still lose concurrent updates.

## Contact form

The EmailJS form in `components/Contact/ContactForm.tsx` uses the following settings.

* `NEXT_PUBLIC_YOUR_SERVICE_ID`: Go to the [Admin Panel](https://dashboard.emailjs.com/admin) of [emailjs.com](https://emailjs.com). If you haven't already added a service then Click on the **Add Service** Button as shown in the image

    ![](https://i.imgur.com/bK5wzkD.png)

    Then choose any method you want I am using **Gmail**

    ![](https://i.imgur.com/zTrFCNJ.png)

    * Then first click on the **Connect Account and log** in with your Gmail account that you want to use to get the emails from.

    * In the second step click on **Create Service** and then copy the **Service ID** and add this ID to `NEXT_PUBLIC_YOUR_SERVICE_ID` in `.env.local`


    ![](https://i.imgur.com/c8ZkUf5.png)

* `NEXT_PUBLIC_YOUR_TEMPLATE_ID`: To get the Template ID visit the [Email Templates](https://dashboard.emailjs.com/admin/templates) section and click on **Create New Template**.

    ![](https://i.imgur.com/TQLrQuz.png)

    And then you will see a window where you can edit your email template after you are satisfied with your template then click on the Save button in the top right corner.

    ![](https://i.imgur.com/98adqhN.png)

    After that you will have your Template ID as shown in the image below:

    ![](https://i.imgur.com/pcqKu3f.png)

* `NEXT_PUBLIC_YOUR_USER_ID`: To get your User ID, Go to [Account](https://dashboard.emailjs.com/admin/account) and then you will be able to see it:

    ![](https://i.imgur.com/oU3tBiY.png)
