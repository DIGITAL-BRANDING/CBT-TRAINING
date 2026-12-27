# Web Push notifications

Kindness One sends published announcements to opted-in browser devices, including when the app is closed where the browser and operating system support background push. The in-app inbox remains available independently.

## Railway setup

1. In `apps/api`, run `npm run push:keys` once. Save the generated `publicKey` and `privateKey` in the Railway API service variables `WEB_PUSH_PUBLIC_KEY` and `WEB_PUSH_PRIVATE_KEY`. Set `WEB_PUSH_SUBJECT` to a contact such as `mailto:admin@example.com` using your real contact address. Keep the private key on the API service only. Keep the same keys across deployments so existing subscriptions continue to work.
2. Deploy the API with `npm run prisma:deploy` in the existing migration step, then deploy the web app. The API must have access to its PostgreSQL database. The web app must use HTTPS and point at the deployed API.
3. On each device, sign in. The dashboard asks users who have not enabled push on that device yet. Select **Enable notifications** and allow the browser permission. Users can also manage push from the notification bell. Use **Send test** to check delivery. On iPhone and iPad, first add the web app to the Home Screen and open it there on a supported OS version.
4. In AdminJS open **System updates** to see active devices and delivery counts, publish an announcement or retry failed deliveries. News and other existing platform notifications also enter the delivery queue when published.

The API checks the persistent queue every 10 seconds and retries temporary failures with increasing delays. A delivered count means the browser push service accepted the message. Device settings, connectivity, battery restrictions and browser policies can still delay or suppress display. Push requires a connection to receive new messages. Existing in-app notifications remain available after reconnecting.

To check the build locally, run `npm run prisma:generate` and `npm run build` in `apps/api`, then `npm run build` in `apps/web`. To apply the migration locally or on Railway, run `npm run prisma:deploy` in the API directory or the corresponding deployment step.
