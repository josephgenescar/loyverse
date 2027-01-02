# Konektem – Caisse Intelligente Haïtienne

Application POS (Point of Sale) complète pour commerçants haïtiens.

## Fichiers

- `index.html` — Page d'accueil (landing page)
- `app.html` — Application caisse (POS)

## Fonctionnalités

- 🛒 Caisse point de vente
- 📦 Gestion des stocks
- 🔗 Intégration API boutique (Piyay & autres)
- 📊 Back Office avec rapports
- 💼 Sant Finans : revni, depans, pwofi ak pewòl
- 🔐 Dwa aksè pou caissier, vendeur, gérant ak propriétaire
- 💊 Mode Pharmacie avec DCI/Dosage
- 📱 Responsive mobile & tablette
- 🗄️ Contact Entreprise → Supabase

## Déploiement

Hébergé sur GitHub Pages : https://[username].github.io/konektem

## PayPal Premium

PayPal itilize Netlify Functions; GitHub Pages pou kont li pa ka kouri pati backend lan.

Nan Netlify, mete environment variables sa yo:

- `PAYPAL_CLIENT_ID` — Client ID PayPal la
- `PAYPAL_CLIENT_SECRET` — Client Secret PayPal la, sèlman sou server la
- `PAYPAL_MODE` — `sandbox` pou tès oswa `live` pou peman reyèl
- `SITE_URL` — URL sit la, pa egzanp `https://konektem.netlify.app`
- `SUPABASE_SERVICE_KEY` — service role key Supabase la

Pou tès, kreye aplikasyon an sou PayPal Developer nan mòd Sandbox epi sèvi ak kont test yo. Anvan pwodiksyon, mete `PAYPAL_MODE=live` epi ranplase kle yo ak Live credentials. PayPal flow sa a se yon peman pou peryòd plan an; si ou bezwen renouvèlman otomatik chak mwa, fòk ou ajoute PayPal Subscriptions ak yon Product/Plan ID apa.

## Finance cloud sync

Anvan ou itilize sync cloud pou depans, achats, fournisseurs ak pewòl, kouri migration ki nan `supabase-finance-migration.sql` nan Supabase SQL Editor.

Konektem kounye a bay kontwòl revni, depans operasyonèl, coût machandiz, pwofi ak peman salè. Li pa ranplase yon sistèm kontablite legal doub-antre: balans, journal debit/kredi, taks legal, fich salè ak audit trail dwe ajoute anvan itilizasyon kòm kontablite ofisyèl.

## Peman abònman Premium ak 4Poch

Premium itilize 4Poch Gateway. Pri yo se 20 USD pou mwa a ak 100 USD pou ane a; chak acha oswa renouvèlman fèt manyèlman nan checkout 4Poch la, pa gen retrè otomatik chak mwa. Backend la fikse pri a epi li verifye peman an sou API 4Poch la anvan li aktive Premium.

Anvan checkout 4Poch la ka anrejistre peman, kouri `supabase-4poch-payments.sql` nan SQL Editor menm pwojè Supabase Konektem lan; li prepare `konektem_payments` ak metadata Premium sou `konektem_users`, epi li kanpe si li jwenn order ID oswa payment token ki double. Li mande schema debaz Konektem lan, espesyalman `konektem_users`. Migrasyon an pa egzekite otomatikman lè w deploye. Aksè owner la bezwen `team_members`; si migrasyon ekip la poko aplike, revize preflight la epi aplike `supabase-team-access-migration.sql` apre migrasyon 4Poch la.

1. Mete API key 4Poch la ak secret key 4Poch la kòm Netlify environment variables `FPOCH_API_KEY` ak `FPOCH_SECRET_KEY`. Pou tès, sèvi ak kle Test ki kòmanse ak `test_gw_` ak `test_sk_`. Kle Live ki kòmanse ak `gw_` ak `sk_` se pou peman reyèl sèlman; pa mete yo nan Git oswa frontend.
2. Mete `SITE_URL` sou URL HTTPS piblik sit la, pa egzanp `https://konektem.netlify.app`. URL retou a kreye otomatikman kòm `/payment-return.html?provider=4poch`; mete webhook 4Poch la sou `https://DOMEN-OU/webhook/4poch`. Webhook lokal pa ka rive jwenn san tunnel HTTPS piblik.
3. Pou Netlify Dev, kopye `.env.example` nan `.env`, mete kle Test yo ansanm ak `SUPABASE_ANON_KEY` ak `SUPABASE_SERVICE_KEY`, epi rekòmanse Netlify Dev:

```powershell
cd "C:\Users\PC\Downloads\abc konektem"
netlify dev
```

4. Louvri `http://localhost:8888/app.html`, konekte kòm pwopriyetè biznis la, epi ale nan meni **Finances → Mon abonnement** pou chwazi plan an epi peye ak 4Poch. Teste acha, peman konfime, peman ki rete an atant, ak peman ki echwe nan mòd Test. Retou a verifye estati a sou server la; retounen sou paj la pa aktive Premium poukont li.
5. Se kle yo ki detèmine si 4Poch ap trete peman an kòm Test oswa Live. Pa chanje pou Live jiskaske tout tès pase epi 4Poch apwouve kont komèsan an. Dokiman piblik 4Poch yo pa garanti dashboard la ap aksepte yon Netlify subdomain; si li refize `konektem.netlify.app`, mande sipò 4Poch oswa itilize yon domèn pèsonalize.

## Web Push pou administratè platfòm ak pwopriyetè biznis

Push web la voye prezans anplwaye, lavant, ranbousman, alèt stock ba, depans ak salè bay pwopriyetè biznis la. Lè yon nouvo kliyan enskri, sistèm nan voye yon alèt bay aparèy administratè platfòm ki deja abòne. Kliyan ki aktive push nan app la resevwa yon mesaj byenveni, yon rapèl 3 jou anvan esè gratis la fini, epi yon lòt mesaj lè esè a fini. Menm jan an, kliyan an ak administratè platfòm la resevwa rapèl 3 jou anvan yon abònman Premium fini ak yon mesaj lè li ekspire. Alèt yo ka parèt menm lè paj Admin Panel oswa app la fèmen.

Apre manm ekip la konekte, aplikasyon an pwopoze aktivasyon push la yon fason ki adapte ak wòl li. Pwopriyetè yo resevwa aktivite ekip la; lòt wòl yo resevwa sèlman mesaj administratè platfòm lan vize pou yo. Kliyan yo dwe aktive push nan app la pou resevwa mesaj byenveni ak rapèl plan yo. Administratè a dwe peze **Alertes** sou telefòn li yon sèl fwa epi aksepte pèmisyon an; apre enskripsyon sa a, telefòn nan ka resevwa nouvo enskripsyon menm lè Admin Panel la fèmen. Nan Admin Panel → **Système → Notifications Push**, administratè a ka voye yon mesaj bay tout aparèy ki enskri, pwopriyetè yo, yon wòl, jiska 20 adrès imel, oswa administratè platfòm yo.

Anvan itilize:

1. Kouri oswa rekouri `supabase-push-notifications.sql` nan Supabase SQL Editor pou kreye tab push yo, tankou abònman push administratè a.
2. Kouri `npx web-push generate-vapid-keys` pou kreye kle VAPID yo; mete `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, ak `VAPID_SUBJECT` nan Netlify. Kenbe kle prive a kòm secret; pa mete l nan frontend oswa nan Git.
3. Mete `SUPABASE_SERVICE_KEY` nan Netlify kòm secret environment variable.
4. Asire `ADMIN_USER`, `ADMIN_PASSWORD`, ak `ADMIN_SESSION_SECRET` konfigire pou Admin Panel la.
5. Konekte sou `admin.html`, peze **Alertes**, epi aksepte pèmisyon navigatè a. Itilizatè app yo dwe peze **Aktive** nan envitasyon an epi aksepte pèmisyon navigatè a.
6. Fonksyon siveyans lan tcheke esè ak abònman yo chak èdtan sou Netlify. Li itilize `trial_start`/`trial_days` (7 jou si pa gen valè) epi menm dire 30/365 jou aplikasyon an itilize pou Premium.

Pou Netlify Dev, mete menm varyab yo nan `.env` epi rekòmanse `netlify dev`. Netlify Dev pa egzekite fonksyon pwograme yo otomatikman; alèt ki depann de lè a teste sou Netlify apre deplwaman. `.env` pa dwe commit.

## QR MonCash et NatCash des commerçants

Exécutez `supabase-payment-methods.sql` dans le SQL Editor Supabase avant le déploiement. Cette migration crée `payment_methods`, les politiques RLS par utilisateur, le bucket privé `merchant-payment-qr` et les champs de confirmation des ventes cloud.

Déployez l’application sur Netlify. La fonction vérifie le token Supabase Auth, puis utilise ce token pour les opérations; les politiques RLS limitent les accès à l’UUID du commerçant. Aucun service-role key n’est nécessaire pour ces QR. `SUPABASE_URL` et `SUPABASE_ANON_KEY` peuvent être définies si le projet Supabase diffère de celui configuré dans l’application. GitHub Pages seul ne peut pas exécuter cette fonction.

Pour tester :

1. Connectez-vous avec le compte du commerçant A, ouvrez « Moyens de paiement », ajoutez un QR MonCash, activez-le et enregistrez. Vérifiez le preview avant l’enregistrement.
2. Faites de même avec NatCash, puis désactivez et réactivez chaque méthode. Remplacez un QR et vérifiez qu’il est mis à jour; supprimez ensuite un QR et confirmez que son bouton n’apparaît plus à la caisse.
3. Ajoutez un article au panier et sélectionnez MonCash ou NatCash. Vérifiez le QR, le nom, le téléphone, le total, le champ de référence et l’avertissement. Annulez une première fois : aucune vente ne doit être créée. Confirmez ensuite « Paiement reçu » et vérifiez le reçu, le caissier, l’heure, la méthode et la référence.
4. Ouvrez le rapport des ventes et le rapport journalier. Vérifiez les totaux espèces/MonCash/NatCash et filtrez les ventes par méthode.
5. Connectez-vous avec un deuxième compte marchand. Confirmez qu’il ne voit pas le QR de A; tentez aussi d’accéder directement à la ligne ou au fichier de A avec la session B et vérifiez que RLS/la fonction refusent l’accès.
6. Testez un faux fichier renommé en `.png`, un fichier de plus de 2 MB après compression, puis les trois langues disponibles. Les faux fichiers et les images trop lourdes doivent être refusés.

Aucune API MonCash ou NatCash n’est appelée : le caissier confirme manuellement le paiement après vérification sur son téléphone.

## Équipe et accès par compte

La migration d’accès équipe, `supabase-team-access-migration.sql`, est le fichier SQL à examiner avant exécution. Elle n’a pas été exécutée. Le fichier `supabase-team-access-preflight.sql` est uniquement un inventaire en lecture seule : ce n’est pas la migration. Les propriétaires déjà présents dans Supabase Auth sont associés pendant la migration. Si un propriétaire historique n’a pas encore de compte Auth, il doit créer un compte avec l’adresse email déjà associée à sa boutique et confirmer cette adresse; à sa première connexion, `claim_legacy_businesses` rattache la boutique existante au lieu d’en créer une deuxième.

La fonction `supabase/functions/invite-team-member/index.ts` doit être déployée comme Edge Function `invite-team-member`. Configurez `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` et `APP_URL` dans les secrets de la fonction uniquement. Ne placez jamais `SUPABASE_SERVICE_ROLE_KEY` dans le navigateur.

Après application de la migration, les opérations du tableau d’administration sur `konektem_payments`, `konektem_codes`, `konektem_logs`, `konektem_presence`, `konektem_support`, `konektem_users`, `konektem_data`, `konektem_products` et `konektem_sales` passent par `netlify/functions/admin-data.js`. Définissez `SUPABASE_SERVICE_ROLE_KEY` (ou `SUPABASE_SERVICE_KEY`) comme variable Netlify côté serveur, avec `ADMIN_SESSION_SECRET`; ces valeurs ne doivent pas être ajoutées au HTML ou au JavaScript client. Le système et les tests RLS ne sont pas validés tant que migration, déploiement et tests owner/manager/cashier ne sont pas effectués.
