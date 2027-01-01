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

## Test 4Poch Gateway nan Netlify Dev

1. Enstale Netlify CLI epi lanse dev lokal la:

```powershell
npm install -g netlify-cli
cd "C:\Users\PC\Downloads\abc konektem"
netlify dev
```

2. Kopye `.env.example` nan `.env`, epi ranplase sèlman valè kle 4Poch sandbox yo:

```text
FPOCH_API_KEY=test_gw_...
FPOCH_SECRET_KEY=test_sk_...
FPOCH_MODE=sandbox
SITE_URL=http://localhost:8888
```

3. Louvri `http://localhost:8888/app.html`. Test 4Poch ap kreye peman sandbox sèlman si `FPOCH_API_KEY` ak `FPOCH_SECRET_KEY` kòmanse ak `test_gw_` ak `test_sk_`.

4. Test API dirèkteman avèk PowerShell:

```powershell
$body = @{
  email = "test@example.com"
  plan = "mensuel"
  site = "4POCH"
} | ConvertTo-Json

Invoke-RestMethod `
  -Uri "http://localhost:8888/.netlify/functions/4poch-payment?action=create" `
  -Method POST `
  -ContentType "application/json" `
  -Body $body
```

Repons la dwe retounen `checkout_url` ak `orderId`.

Webhook la se `http://localhost:8888/webhook/4poch`. Dashboard 4Poch pa ka voye webhook nan localhost dirèkteman; itilize yon tunnel public pandan dev oswa teste webhook `4Poch → Test Webhook` sou yon URL deploy Netlify.

## Web Push pou administratè platfòm ak pwopriyetè biznis

Push web la voye prezans anplwaye, lavant, ranbousman, alèt stock ba, depans ak salè bay pwopriyetè biznis la. Li voye nouvo enskripsyon, abònman Premium konfime, fen esè gratis la, rapèl 3 jou anvan abònman an fini, ak fen abònman an bay administratè platfòm la. Alèt platfòm yo mache menm lè Admin Panel la fèmen.

Anvan itilize:

1. Kouri oswa rekouri `supabase-push-notifications.sql` nan Supabase SQL Editor pou kreye tab push yo, tankou abònman push administratè a.
2. Kouri `npx web-push generate-vapid-keys` pou kreye kle VAPID yo; mete `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, ak `VAPID_SUBJECT` nan Netlify. Kenbe kle prive a kòm secret; pa mete l nan frontend oswa nan Git.
3. Mete `SUPABASE_SERVICE_KEY` nan Netlify kòm secret environment variable.
4. Asire `ADMIN_USER`, `ADMIN_PASSWORD`, ak `ADMIN_SESSION_SECRET` konfigire pou Admin Panel la.
5. Konekte sou `admin.html`, peze **Alertes**, epi aksepte pèmisyon navigatè a. Pou alèt biznis, pwopriyetè a ale nan Paramètres → Notifications → Activer.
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
