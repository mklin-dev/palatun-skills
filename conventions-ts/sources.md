# conventions-ts — sources

Une règle d'un type liée à une version (son marqueur : `SKILL.md` § Le registre) ou qui tranche
contre l'usage cite sa source ici ; la vérifier avant de rouvrir la règle.

| Règle | Où dans le skill | Source |
| --- | --- | --- |
| `moduleResolution: node`, `strict` par défaut | `setup.md` § TypeScript — config | https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/ · https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/ |
| `enum`, `import type` | `setup.md` § TypeScript — config | https://www.typescriptlang.org/tsconfig/#erasableSyntaxOnly |
| `useEffect(async…)` | `setup.md` § ESLint | https://typescript-eslint.io/rules/no-misused-promises/ · essai local TS 6.0.3, `@types/react` 19 |
| `src/`, `reactCompiler`, `cacheComponents` : les défauts de `create-next-app` | `archi.md` § Squelette · `socle.md` § React | essai local `create-next-app@16.5.1 --yes` (2026-12-13) : `app/` à la racine, sans `babel-plugin-react-compiler`, `cacheComponents: true` |
| `react-hooks` des presets | `setup.md` § ESLint | tarball `eslint-config-next@16.4.3` `dist/index.js` · https://github.com/facebook/react/blob/main/packages/eslint-plugin-react-hooks/README.md |
| `<Activity hidden>` | `references/react-details.md` | https://react.dev/reference/react/Activity · https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents |
| `try` non compilé | `references/react-details.md` | tarball `babel-plugin-react-compiler@1.0.0` `dist/index.js` (« Support ThrowStatement inside of try/catch », « Support value blocks… within a try/catch statement ») |
| `queryClient.query()` | `references/react-details.md` | https://github.com/TanStack/query/releases/tag/%40tanstack%2Fquery-core%405.102.0 |
| `'static'`, `refetchInterval` | `references/react-details.md` | https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults |
| `signal` et `cancelQueries` | `references/react-details.md` | `@tanstack/query-core@5.105.0` `src/retryer.ts:167-191` · https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation |
| Routes seules dans `app/` | `profils/expo.md` § Squelette | https://docs.expo.dev/router/basics/core-concepts/ · https://github.com/expo/expo/tree/main/templates/expo-template-default/src |
| Sens unique, pas de barrel | `archi.md` § Règle d'import et verrou | https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md · https://tkdodo.eu/blog/please-stop-using-barrel-files |
| Verrou sous ESLint 10 | `archi.md` § Règle d'import et verrou | https://github.com/import-js/eslint-plugin-import · https://eslint.org/docs/v9.x/use/core-concepts/glossary |
| Refus en valeur de retour | `profils/next.md` § Actions | https://nextjs.org/docs/app/getting-started/error-handling |
| `'use cache'` par org, fonction non exportée | `profils/next.md` § Rendu, erreurs et cache | `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md` (next 16.4.6) § Step 4 |
| `allowedOrigins` derrière un proxy | `references/next-socle.md` § Sécurité | `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/serverActions.md` (next 16.4.6) § allowedOrigins |
| `captureException`, `onRequestError` | `references/next-socle.md` § Erreurs et Sentry | https://docs.sentry.io/platforms/javascript/guides/nextjs/capturing-errors · https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation |
| `enabled` plutôt que `skipToken` | `profils/expo.md` § Données | `@tanstack/query-core@5.104.5` `build/modern/utils.js:302` · https://tanstack.com/query/latest/docs/framework/react/guides/disabling-queries |
| `queryOptions` comme abstraction | `profils/expo.md` § Données | https://tkdodo.eu/blog/creating-query-abstractions · https://tanstack.com/query/latest/docs/framework/react/guides/query-options |
| Factory de clés | `socle.md` § React | https://tkdodo.eu/blog/effective-react-query-keys |
| Monorepo à la 2ᵉ app | `archi.md` § Interdits | https://docs.expo.dev/guides/monorepos/ · https://turborepo.dev/docs/crafting-your-repository/structuring-a-repository |
| Ni arborescence ni `AGENTS.md` par feature | `setup.md` § La doc du projet | https://arxiv.org/html/2602.11988 · https://code.claude.com/docs/en/best-practices · https://matklad.github.io/2021/02/06/ARCHITECTURE.md.html · https://agents.md/ |
| `router.refresh()` | `references/next-socle.md` § Cache | https://nextjs.org/docs/app/api-reference/functions/use-router |
| 200 lignes, procédures en skills, `disable-model-invocation` | `setup.md` § La doc du projet | https://code.claude.com/docs/en/best-practices · https://code.claude.com/docs/en/memory · https://code.claude.com/docs/en/skills |
| `CLAUDE.md` masque `AGENTS.md`, `/doctor prompt-audit` | `setup.md` § La doc du projet | https://code.claude.com/docs/en/memory |
| Codex : 32 KiB | `setup.md` § La doc du projet | https://github.com/openai/codex/issues/36371 · https://developers.openai.com/codex/guides/agents-md |
| tRPC plutôt qu'oRPC | `references/api-socle.md` § La stack | https://api.npmjs.org/downloads/point/2026-10-01:2026-10-31/@trpc/server · https://api.npmjs.org/downloads/point/2026-10-01:2026-10-31/@orpc/server |
| Pas `trpcMiddleware`, `onError` du handler | `references/api-socle.md` § Observabilité | tarball `@sentry/core@11.12.0` `build/esm/trpc.js` · https://trpc.io/docs/server/error-handling · tarball `@hono/trpc-server@0.4.2` `dist/index.js` (`...rest` transmis) |
| `@trpc/tanstack-react-query` | `references/expo-socle.md` § Le client de l'API | https://trpc.io/docs/client/tanstack-react-query/setup · https://trpc.io/docs/client/react |
| Better Auth sur Hono | `references/api-socle.md` § Auth | https://better-auth.com/docs/integrations/hono |
| Changements additifs | `profils/api.md` § Procédures | https://dev.to/hirodeath/sharing-trpc-v11-types-between-nextjs-and-expo-a-real-world-indie-web-ios-setup-3067 |
| `allowTypeImports` | `setup.md` § ESLint | https://typescript-eslint.io/rules/no-restricted-imports/ |
| Montées groupées | `references/api-socle.md` § La stack | https://better-auth.com/blog/security-release-2026-11-03 · `npm view @trpc/client@11.28.0 peerDependencies` |
| CLI `auth` | `references/api-socle.md` § Auth | `npm view @better-auth/cli deprecated` · `npm view auth dist-tags` · https://better-auth.com/docs/concepts/cli |
| Plugins de Better Auth | `references/api-socle.md` § Auth | https://better-auth.com/docs/plugins/email-otp · https://better-auth.com/docs/plugins/organization · https://better-auth.com/docs/plugins/bearer |
| `aria-*` plutôt qu'`accessibilityState` | `references/expo-socle.md` § Accessibilité | tarball `react-native-web@0.21.4` `dist/modules/createDOMProps/index.js` (lit `aria-checked`, jamais `accessibilityState`) |
| Lien tRPC | `references/expo-socle.md` § Le client de l'API | https://trpc.io/docs/client/links/httpBatchStreamLink · https://trpc.io/docs/client/links/httpBatchLink |
| `uuidv7()` | `references/base.md` | https://www.postgresql.org/docs/18/functions-uuid.html |
| Middlewares Hono, arrêt propre | `references/api-socle.md` § Serveur | https://hono.dev/docs/middleware/builtin/cors · https://hono.dev/docs/getting-started/nodejs |
| Taille d'un envoi présigné | `references/api-socle.md` § Fichiers | https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-HTTPPOSTConstructPolicy.html · https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html |
| Le comportement au lint | `profils/api.md` § Erreurs et journal | https://arxiv.org/abs/2604.09409 · https://arxiv.org/abs/2610.06193 |
| Un module vers le journal et Sentry | `references/api-socle.md` § Observabilité | https://github.com/formbricks/formbricks (`reportApiError`) · https://docs.sentry.io/platforms/javascript/guides/hono/manual-setup/ |
| Sentry sur Hono et tRPC, `onUnhandledRejection` | `references/api-socle.md` § Observabilité, `references/sentry.md` | https://docs.sentry.io/platforms/javascript/guides/hono/ · tarball `@sentry/node@11.17.0` (`integrations/onunhandledrejection.js`) · tarball `@hono/trpc-server@0.4.2` |
| pino, `DrizzleQueryError` | `references/api-socle.md` § Serveur | https://github.com/pinojs/pino/blob/main/docs/web.md · tarballs `drizzle-orm@0.45.4` (`errors.js`) et `drizzle-orm@1.0.0-rc.6` (`errors.js`, `pg-core/session.js`) |
| `strict-type-checked` | `setup.md` § ESLint | https://typescript-eslint.io/users/configs/#strict-type-checked · tarball `@typescript-eslint/eslint-plugin@8.72.2` `dist/configs/flat/strict-type-checked.js` |
| Règles de `comportement()` | `profils/api.md` § Erreurs et journal | https://eslint.org/docs/latest/rules/no-restricted-globals · https://eslint.org/docs/latest/rules/preserve-caught-error · https://typescript-eslint.io/rules/only-throw-error/ · https://typescript-eslint.io/rules/return-await/ · https://eslint-community.github.io/eslint-plugin-eslint-comments/rules/require-description.html |
| `onAPIError: { throw: true }` | `references/api-socle.md` § Observabilité | https://www.better-auth.com/docs/reference/options (`onAPIError`) · un test de la route d'auth sur Hono, rouge sans l'option |
| Sentry 11 : `dataCollection`, `--import`, `@sentry/hono` | `references/sentry.md`, `references/api-socle.md` § Observabilité | https://github.com/getsentry/sentry-javascript/blob/develop/MIGRATION.md · https://docs.sentry.io/platforms/javascript/guides/hono/ |
| Erreur `pg` dans `cause`, 500 hors `TRPCError` | `profils/api.md` § Accès aux données | tarballs `drizzle-orm@0.45.4` et `drizzle-orm@1.0.0-rc.5` (`errors.js`) · https://github.com/trpc/trpc/blob/main/packages/server/src/unstable-core-do-not-import/error/TRPCError.ts |
| `BAD_REQUEST` de Zod, `data.httpStatus` | `references/api-socle.md` § Le socle tRPC | https://github.com/trpc/trpc/blob/main/packages/server/src/unstable-core-do-not-import/middleware.ts · tarball `zod@4.6.7` `v4/core/errors.js` |
| `getCookie()` sur web | `references/expo-socle.md` § Le client de l'API | tarball `@better-auth/expo@1.7.23` `dist/client.js:628-629` · tarball `expo-secure-store@58.0.3` `build/ExpoSecureStore.web.js` · tarball `better-auth@1.7.22` `client/config.mjs` |
| Invitation, `disableSignUp` | `references/api-socle.md` § Organisations, § Auth | tarball `better-auth@1.7.22` `plugins/organization/routes/crud-invites.mjs` · `plugins/email-otp/routes.mjs` |
| Lot tRPC, `maxBatchSize` | `references/api-socle.md` § Le socle tRPC | https://github.com/trpc/trpc/blob/main/packages/client/src/links/httpBatchLink.ts · https://trpc.io/docs/client/links/httpBatchLink |
| Plugin `import`, import non résolu | `references/api-socle.md` § Le lint | https://github.com/import-js/eslint-plugin-import/blob/main/src/index.js · tarball `eslint-plugin-import@2.32.0` `lib/rules/no-restricted-paths.js` |
| `csrf()` de Hono | `references/api-socle.md` § Auth | https://hono.dev/docs/middleware/builtin/csrf · tarball `hono@4.13.18` `dist/middleware/csrf/index.js` · tarball `better-auth@1.7.26` `dist/api/middlewares/origin-check.mjs` |
| Refus journalisés (ASVS 16.3) | `references/api-socle.md` § Observabilité | https://github.com/OWASP/ASVS/tree/master/5.0/en (16.3) |
| Nom de fichier généré | `references/api-socle.md` § Fichiers | https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html |
| `clear()` | `references/expo-socle.md` § Auth et session | https://tanstack.com/query/v5/docs/reference/QueryClient |
| Client Better Auth d'Expo | `references/api-socle.md` § Auth, `profils/expo.md` § Erreurs, réseau et session | https://better-auth.com/docs/integrations/expo · https://better-auth.com/docs/concepts/typescript |
| `generateId: 'uuid'` | `references/api-socle.md` § Auth | https://better-auth.com/docs/concepts/database |
| Safari (ITP) | `references/api-socle.md` § Auth | https://better-auth.com/docs/concepts/cookies |
| `NODE_ENV` | `references/api-socle.md` § Serveur | https://trpc.io/docs/server/error-handling · tarball `better-auth@1.7.23` `dist/context/create-context.mjs` |
| `_def.procedures`, `_def.type` | `references/api-socle.md` § Tests de structure | tarball `@trpc/server@11.28.1` `src/unstable-core-do-not-import/router.ts` (`procedures[newPath]`), `procedure.ts` (`type`) |
| Un fichier par procédure, SQL à part | `profils/api.md` § Squelette | https://github.com/documenso/documenso/tree/main/packages/trpc/server · https://github.com/calcom/cal.com/tree/main/packages/trpc/server · https://github.com/midday-ai/midday/tree/main/apps/api/src |
| Feature de référence | `profils/api.md` § Squelette | https://www.thoughtworks.com/radar/techniques/anchoring-coding-agents-to-a-reference-application · https://code.claude.com/docs/en/best-practices |
| pg-boss plutôt que BullMQ | `references/api-socle.md` § La stack, § Jobs | https://api.npmjs.org/downloads/point/last-week/pg-boss · https://api.npmjs.org/downloads/point/last-week/bullmq |
| pg-boss : transaction, files, relances, rétention, `tz`, `stop` | `references/api-socle.md` § Jobs, § Serveur | tarball `pg-boss@12.38.2` `dist/adapters/drizzle.d.ts`, `dist/manager.js` (`Queue … does not exist`), `dist/types.d.ts` (`retryBackoff`), `dist/timekeeper.js` (`tz`), `dist/index.js` (`stop`) |
| `pg_cron` absent | `references/api-socle.md` § Jobs | https://github.com/docker-library/postgres/blob/master/18/trixie/Dockerfile |
| `stop_grace_period` | `references/api-socle.md` § Serveur | https://docs.docker.com/reference/compose-file/services/#stop_grace_period |
| Suppression du compte | `references/api-socle.md` § Auth | https://developer.apple.com/support/offering-account-deletion-in-your-app/ · https://support.google.com/googleplay/android-developer/answer/13327111 · https://better-auth.com/docs/concepts/users-accounts |
| Compte de test, `generateOTP` | `references/api-socle.md` § Auth | https://developer.apple.com/app-store/review/guidelines/ (2.1) · https://support.google.com/googleplay/android-developer/answer/15748846 · tarball `better-auth@1.7.28` `dist/plugins/email-otp/otp-token.mjs` |
| OTP : durée, `storeOTP` | `references/api-socle.md` § Auth | https://github.com/OWASP/ASVS/blob/master/5.0/en/0x15-V6-Authentication.md (6.5.5) · https://better-auth.com/docs/plugins/email-otp · tarball `better-auth@1.7.28` `dist/plugins/email-otp/index.mjs` |
| Session : durée maximale, `cookieCache` | `references/api-socle.md` § Auth | https://better-auth.com/docs/concepts/session-management · https://github.com/better-auth/better-auth/security/advisories/GHSA-fvxx-76fc-893x |
| Rate limit de Better Auth | `references/api-socle.md` § Auth | tarball `better-auth@1.7.28` `dist/api/rate-limiter/index.mjs` · https://better-auth.com/docs/concepts/rate-limit |
| Rôles multiples, permission plutôt que rôle | `references/api-socle.md` § Organisations | tarball `better-auth@1.7.28` `dist/plugins/organization/roles.mjs` · https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html |
| Journal d'audit | `profils/api.md` § Accès aux données | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html · https://github.com/OWASP/ASVS/tree/master/5.0/en (16.3) |
| Hook `after` | `references/api-socle.md` § Auth | https://better-auth.com/docs/concepts/hooks |
| Version minimale de l'app | `references/api-socle.md` § Le socle tRPC | https://clerk.com/changelog/2026-11-03-minimum-app-version · https://docs.expo.dev/versions/latest/sdk/application/ |
| `no-store`, CSP de `secureHeaders` | `references/api-socle.md` § Serveur | https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html · tarball `hono@4.13.21` `dist/middleware/secure-headers/secure-headers.js` |
| Délais de Postgres et de `pg` | `references/api-socle.md` § Serveur | https://www.postgresql.org/docs/current/runtime-config-client.html · https://node-postgres.com/apis/client |
| Contexte, `withIsolationScope`, `release` | `references/api-socle.md` § Observabilité | https://docs.sentry.io/platforms/javascript/guides/node/enriching-events/scopes/ · https://docs.sentry.io/platforms/javascript/guides/node/configuration/releases/ |
| Traces, propagation, `databaseQueryData` | `references/sentry.md` | https://sentry.io/pricing/ · tarball `@sentry/react-native@8.36.0` `dist/js/tracing/reactnativetracing.js` · tarball `@sentry/core@11.17.0` `build/types/types/datacollection.d.ts` |
| Transaction nommée par sa route, sondes par `ignoreSpans` | `references/sentry.md` | https://docs.sentry.io/platforms/javascript/guides/node/enriching-events/transaction-name/ · https://docs.sentry.io/platforms/javascript/guides/node/migration/v10-to-v11/ (`ignoreSpans` sur `url.path`) · tarball `@sentry/core@11.16.0` `build/esm/integrations/http/server-subscription.js` (nom = la méthode en mode stream) |
| Push sans Expo | `references/api-socle.md` § Jobs | https://docs.expo.dev/push-notifications/sending-notifications-custom/ |
| Pinning, attestation | `references/api-socle.md` § La stack | https://cheatsheetseries.owasp.org/cheatsheets/Pinning_Cheat_Sheet.html · https://github.com/OWASP/maswe (MASWE-0056) |
| knip : `!`, `x.web.tsx`, plugin Next | `setup.md` § knip | https://knip.dev/features/production-mode · tarball `knip@6.49.0` `dist/plugins/next/index.js` (`enablers`), `dist/constants.js` · essai sur une app Expo (fichiers `.web.tsx` signalés sans le bloc `entry`) |
| Une règle à un endroit (base, API, app) | `profils/api.md` § Accès aux données | https://martinfowler.com/articles/dblogic.html · https://www.postgresql.org/docs/current/ddl-constraints.html · https://trpc.io/docs/server/authorization |
| `capabilities` renvoyées par le serveur | `profils/api.md` § Procédures, `profils/expo.md` § Données | https://docs.github.com/en/graphql/reference/interfaces (`viewerCanUpdate`) · https://developers.google.com/workspace/drive/api/reference/rest/v3/files (`capabilities`) |
| 503 plutôt que 429 pour une file pleine | `profils/api.md` § Erreurs et journal, `references/api-socle.md` § Le socle tRPC | https://www.rfc-editor.org/rfc/rfc9110#section-15.6.4 ; le 4xx définitif est la règle du classifieur de l'app, pas de la RFC (§ 15.5 admet un 4xx temporaire) |
| Compteur d'échecs OTP par adresse | `references/api-socle.md` § Auth | https://pages.nist.gov/800-63-4/sp800-63b.html (« Generating a new authentication secret SHALL NOT reset the failed authentication count », 100 échecs au plus) · `better-auth@1.7.26` `dist/plugins/email-otp/routes.mjs` (`allowedAttempts`, 3 par code) |
| Routes de Better Auth en liste blanche | `references/api-socle.md` § Auth | `better-auth@1.7.26` `dist/api/index.mjs` (`disabledPaths`, liste noire), `dist/api/to-auth-endpoints.mjs` (`path` des endpoints), `dist/api/routes/update-user.mjs` (`/delete-user/callback`) |
| `disableSessionRefresh`, pas de plafond maison | `references/api-socle.md` § Auth | tarball `better-auth@1.7.26` `dist/api/routes/session.mjs:181-183` · https://better-auth.com/docs/concepts/session-management |
| `shadcn/no-restyle` seul en `expo`, sans `no-inline-styles` | `profils/expo.md` § UI, tests et secrets | https://github.com/shadcn-ui/lint/blob/main/docs/adoption.md (Tailwind 4 annoncé, React Native jamais cité) · essai local `@shadcn/lint@0.2.5` sur NativeWind 4 (Tailwind 3) : `no-restyle` tourne sans lire le Tailwind du projet ; `no-inline-styles` refuse `StyleSheet.absoluteFill`, la zone sûre, un style animé |
