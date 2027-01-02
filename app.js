

// ════════════ STATE ════════════
var S = {
  products:[], categories:[], sales:[], clients:[], tickets:[], cart:[],
  connections:[], csvBuf:[], depenses:[], payroll:[], retraits:[], attendance:[],
  editProd:null, viewSale:null, editClient:null, editEmp:null, activeCat:'',
  curImg:'', selPlanId:'mensuel', selPlanTxt:'2 500 HTG/mois',
  settings:{
    bizname:'', cashier:'', currency:'HTG', sector:'',
    language:'fr',
    tax:0, receiptmsg:'Merci pour votre confiance !',
    showReceipt:true, onboardingDone:false,
    plan:'trial', trialStart:null,
    minNetMargin:20, maxOwnerWithdrawalPct:30
  }
};
var CLEAN_START_STATE=JSON.parse(JSON.stringify(S));
var LEGACY_LOCAL_DATA=null;

// Supabase Auth session passed from the landing page. Kept in memory only.
var AUTH_ACCESS_TOKEN='', AUTH_REFRESH_TOKEN='', AUTH_USER_EMAIL='', AUTH_USER_ID='';
var CURRENT_MEMBERSHIP=null;
var TEAM_MEMBERS=[];
var MERCHANT_PAYMENT_METHODS=[];
var PAYMENT_METHODS_LOADED=false;
var PAYMENT_METHODS_ERROR=false;
var PENDING_PAYMENT_IMAGES={};
function decodeJwtPayload(token){
  if(!token || typeof token !== 'string') return null;
  var parts = token.split('.');
  if(parts.length < 2) return null;
  try{
    var payload = parts[1].replace(/-/g,'+').replace(/_/g,'/');
    while(payload.length % 4 !== 0) payload += '=';
    return JSON.parse(atob(payload));
  }catch(e){
    return null;
  }
}
function isAuthSessionValid(token){
  if(!token) return false;
  var payload = decodeJwtPayload(token);
  if(!payload) return false;
  var exp = Number(payload.exp || payload.expiry || 0);
  if(exp && exp * 1000 <= Date.now()) return false;
  return true;
}
function saveAuthSessionToStorage(){
  try{
    if(window.localStorage){
      window.localStorage.setItem('konektem_auth', JSON.stringify({
        access_token: AUTH_ACCESS_TOKEN || '',
        refresh_token: AUTH_REFRESH_TOKEN || '',
        email: AUTH_USER_EMAIL || ''
      }));
    }
  }catch(e){}
}
function clearAuthSession(){
  AUTH_ACCESS_TOKEN='';
  AUTH_REFRESH_TOKEN='';
  AUTH_USER_EMAIL='';
  AUTH_USER_ID='';
  try{ if(window.localStorage) window.localStorage.removeItem('konektem_auth'); }catch(e){}
  if(window.history && window.history.replaceState){
    var cleanUrl = window.location.pathname + window.location.search;
    window.history.replaceState({}, document.title, cleanUrl);
  }
}
function readAuthSessionFromStorage(){
  try{
    if(!window.localStorage) return false;
    var raw = window.localStorage.getItem('konektem_auth');
    if(!raw) return false;
    var data = JSON.parse(raw);
    if(!data || !data.access_token) return false;
    if(!data.refresh_token && !isAuthSessionValid(data.access_token)){
      clearAuthSession();
      return false;
    }
    AUTH_ACCESS_TOKEN = data.access_token || '';
    AUTH_REFRESH_TOKEN = data.refresh_token || '';
    var payload = decodeJwtPayload(AUTH_ACCESS_TOKEN);
    AUTH_USER_ID = payload && payload.sub || '';
    AUTH_USER_EMAIL = data.email || '';
    if(!AUTH_USER_EMAIL){
      AUTH_USER_EMAIL = (payload && (payload.email || (payload.user_metadata && payload.user_metadata.email) || '')) || '';
    }
    return true;
  }catch(e){
    clearAuthSession();
    return false;
  }
}
(function readAuthSession(){
  var hash=window.location.hash.replace(/^#/,'');
  if(!hash){
    if(readAuthSessionFromStorage()){
      saveAuthSessionToStorage();
    }
    return;
  }
  var params=new URLSearchParams(hash);
  AUTH_ACCESS_TOKEN=params.get('access_token')||'';
  AUTH_REFRESH_TOKEN=params.get('refresh_token')||'';
  if(AUTH_ACCESS_TOKEN){
    try{
      var payload = decodeJwtPayload(AUTH_ACCESS_TOKEN);
      AUTH_USER_ID = payload && payload.sub || '';
      AUTH_USER_EMAIL = (payload && (payload.email || (payload.user_metadata && payload.user_metadata.email) || '')) || '';
      saveAuthSessionToStorage();
      if(window.history && window.history.replaceState){
        var cleanUrl = window.location.pathname + window.location.search;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    }catch(e){
      AUTH_USER_EMAIL='';
      clearAuthSession();
    }
  } else if(readAuthSessionFromStorage()){
    saveAuthSessionToStorage();
  }
})();

var TRIAL_LIMIT_ARTICLES = 50;
var TRIAL_LIMIT_SALES = 30;
var TRIAL_DAYS = 7;

var LANGUAGE_PACKS = {
  fr:{welcome:'Bienvenue sur Konektem 👋',setup:'Configurez votre boutique. Votre compte est déjà connecté.',shop:'Nom de votre boutique',cashier:'Nom du caissier',currency:'Devise',language:'Langue',continue:'Continuer →',sector:'Votre secteur d’activité',sectorSub:'L’application s’adapte automatiquement à votre domaine.',ready:'Tout est prêt ! 🎉',launch:'🚀 Lancer Konektem',quick:'CONFIGURATION RAPIDE',sales:'Vente',receipts:'Reçus',products:'Articles',tickets:'Tickets ouverts',clients:'Clients',team:'Équipe / Caissiers',suppliers:'Fournisseurs & Achats',daily:'Rapport journalier',finance:'Santé financière',settings:'Paramètres',shopPlaceholder:'Ex: Pharmacie Saint-Louis',cashierPlaceholder:'Ex: Jean-Baptiste',currencies:['HTG – Gourde Haïtienne','USD – Dollar Américain','EUR – Euro','DOP – Peso Dominicain']},
  en:{welcome:'Welcome to Konektem 👋',setup:'Set up your business. Your account is already signed in.',shop:'Business name',cashier:'Cashier name',currency:'Currency',language:'Language',continue:'Continue →',sector:'Your business sector',sectorSub:'The app automatically adapts to your business.',ready:'Everything is ready! 🎉',launch:'🚀 Launch Konektem',quick:'QUICK SETUP',sales:'Sales',receipts:'Receipts',products:'Products',tickets:'Open tickets',clients:'Customers',team:'Team / Cashiers',suppliers:'Suppliers & Purchases',daily:'Daily report',finance:'Financial health',settings:'Settings',shopPlaceholder:'Example: Saint-Louis Pharmacy',cashierPlaceholder:'Example: Jean-Baptiste',currencies:['HTG – Haitian Gourde','USD – US Dollar','EUR – Euro','DOP – Dominican Peso']},
  es:{welcome:'Bienvenido a Konektem 👋',setup:'Configura tu negocio. Tu cuenta ya está conectada.',shop:'Nombre del negocio',cashier:'Nombre del cajero',currency:'Moneda',language:'Idioma',continue:'Continuar →',sector:'Tu sector de actividad',sectorSub:'La aplicación se adapta automáticamente a tu negocio.',ready:'¡Todo está listo! 🎉',launch:'🚀 Iniciar Konektem',quick:'CONFIGURACIÓN RÁPIDA',sales:'Ventas',receipts:'Recibos',products:'Productos',tickets:'Tickets abiertos',clients:'Clientes',team:'Equipo / Cajeros',suppliers:'Proveedores y Compras',daily:'Informe diario',finance:'Salud financiera',settings:'Configuración',shopPlaceholder:'Ejemplo: Farmacia Saint-Louis',cashierPlaceholder:'Ejemplo: Jean-Baptiste',currencies:['HTG – Gourda haitiana','USD – Dólar estadounidense','EUR – Euro','DOP – Peso dominicano']}
};

var PAYMENT_LABELS={
  fr:{pageTitle:'Moyens de paiement',accountName:'Nom du compte (optionnel)',phoneNumber:'Téléphone (optionnel)',qrImage:'Image QR (PNG, JPG, WebP, 2 MB max)',active:'Actif',save:'Enregistrer',deleteQr:'Supprimer le QR',allMethods:'Tous les paiements',cash:'Espèces',loading:'Chargement des moyens de paiement…',noAuth:'Reconnectez-vous pour gérer les moyens de paiement.',loadError:'Impossible de charger les moyens de paiement. Vérifiez le déploiement Netlify.',saved:'Moyen de paiement enregistré.',deleted:'QR supprimé.',fileUnsupported:'Choisissez une vraie image PNG, JPG ou WebP.',imageLoadError:'Impossible de lire cette image.',fileTooLarge:'L’image compressée dépasse 2 MB.',noQr:'Aucun QR actif pour ce moyen de paiement.',settingsLink:'Moyens de paiement',askOwner:'Demandez au propriétaire de configurer un QR.',account:'Compte',phone:'Téléphone',amount:'Montant total à payer',reference:'Référence de paiement (optionnel)',referencePlaceholder:'ID transaction ou 4 derniers chiffres du téléphone',warning:'Verifye peman an sou telefòn ou (SMS/notifikasyon), pa sou ekran kliyan an.',cancel:'Annuler',received:'Paiement reçu',confirmTitle:'Confirmer le paiement reçu',setupHint:'Aucun QR actif. Configurez un QR dans Moyens de paiement.',activeRequired:'Ajoutez un QR avant d’activer ce moyen de paiement.'},
  en:{pageTitle:'Payment methods',accountName:'Account name (optional)',phoneNumber:'Phone number (optional)',qrImage:'QR image (PNG, JPG, WebP, 2 MB max)',active:'Active',save:'Save',deleteQr:'Delete QR',allMethods:'All payment methods',cash:'Cash',loading:'Loading payment methods…',noAuth:'Sign in again to manage payment methods.',loadError:'Unable to load payment methods. Check the Netlify deployment.',saved:'Payment method saved.',deleted:'QR deleted.',fileUnsupported:'Choose a valid PNG, JPG, or WebP image.',imageLoadError:'Unable to read this image.',fileTooLarge:'The compressed image exceeds 2 MB.',noQr:'No active QR is configured for this payment method.',settingsLink:'Payment methods',askOwner:'Ask the shop owner to configure a QR code.',account:'Account',phone:'Phone',amount:'Total amount due',reference:'Payment reference (optional)',referencePlaceholder:'Transaction ID or customer phone last 4 digits',warning:'Verify the payment on your phone (SMS/notification), not on the customer screen.',cancel:'Cancel',received:'Payment received',confirmTitle:'Confirm payment received',setupHint:'No active QR. Configure one in Payment methods.',activeRequired:'Add a QR before activating this payment method.'},
  es:{pageTitle:'Métodos de pago',accountName:'Nombre de la cuenta (opcional)',phoneNumber:'Teléfono (opcional)',qrImage:'Imagen QR (PNG, JPG, WebP, máximo 2 MB)',active:'Activo',save:'Guardar',deleteQr:'Eliminar QR',allMethods:'Todos los pagos',cash:'Efectivo',loading:'Cargando métodos de pago…',noAuth:'Inicia sesión de nuevo para gestionar los métodos de pago.',loadError:'No se pudieron cargar. Comprueba el despliegue de Netlify.',saved:'Método de pago guardado.',deleted:'QR eliminado.',fileUnsupported:'Elige una imagen PNG, JPG o WebP válida.',imageLoadError:'No se pudo leer esta imagen.',fileTooLarge:'La imagen comprimida supera los 2 MB.',noQr:'No hay un QR activo para este método de pago.',settingsLink:'Métodos de pago',askOwner:'Pide al propietario que configure un código QR.',account:'Cuenta',phone:'Teléfono',amount:'Importe total a pagar',reference:'Referencia de pago (opcional)',referencePlaceholder:'ID de transacción o últimos 4 dígitos del teléfono',warning:'Verifica el pago en tu teléfono (SMS/notificación), no en la pantalla del cliente.',cancel:'Cancelar',received:'Pago recibido',confirmTitle:'Confirmar pago recibido',setupHint:'No hay un QR activo. Configura uno en Métodos de pago.',activeRequired:'Añade un QR antes de activar este método de pago.'}
};
function paymentText(key){var lang=S.settings.language||'fr',pack=PAYMENT_LABELS[lang]||PAYMENT_LABELS.fr;return pack[key]||PAYMENT_LABELS.fr[key]||key;}

var FINANCE_LABELS = {
  fr:{title:'Santé financière',summary:'Résumé financier',today:'Aujourd’hui',month:'Ce mois-ci',all:'Tout',expenses:'Dépenses',addExpense:'+ Dépense',payroll:'Paie',paySalary:'+ Payer un salaire',insights:'Indicateurs de décision',revenue:'CHIFFRE D’AFFAIRES',expensesKpi:'DÉPENSES',paidSalary:'SALAIRES PAYÉS',netProfit:'BÉNÉFICE NET',salesCount:'vente(s)',expenseCount:'entrée(s)',payCount:'paiement(s)',grossCost:'Coût des marchandises vendues',grossProfit:'Bénéfice brut',operatingExpenses:'Dépenses opérationnelles',salary:'Salaires',noData:'Aucune donnée pour cette période.',positive:'✅ L’entreprise est rentable. La marge brute est de {margin} % ; continuez à suivre les dépenses pour protéger le bénéfice net.',negative:'⚠️ Les dépenses dépassent le bénéfice brut. Revoyez les dépenses opérationnelles et les prix.',empty:'Ajoutez votre première vente pour obtenir des indicateurs financiers.',operation:'Opération',date:'Date',newExpense:'Nouvelle dépense',description:'Description',category:'Catégorie',amount:'Montant',cancel:'Annuler',save:'Enregistrer',paySalaryTitle:'Payer un salaire',employee:'Employé',salaryAmount:'Montant du salaire',categories:['Opération','Transport','Loyer','Matériel','Taxe','Autre'],savedExpense:'✅ Dépense enregistrée',missingEmployee:'Ajoutez un employé avant de payer un salaire',requiredExpense:'Description et montant obligatoires',requiredEmployee:'Employé et montant obligatoires',savedSalary:'✅ Salaire enregistré'},
  en:{title:'Financial health',summary:'Financial summary',today:'Today',month:'This month',all:'All time',expenses:'Expenses',addExpense:'+ Expense',payroll:'Payroll',paySalary:'+ Pay salary',insights:'Decision indicators',revenue:'REVENUE',expensesKpi:'EXPENSES',paidSalary:'SALARIES PAID',netProfit:'NET PROFIT',salesCount:'sale(s)',expenseCount:'entry(ies)',payCount:'payment(s)',grossCost:'Cost of goods sold',grossProfit:'Gross profit',operatingExpenses:'Operating expenses',salary:'Salaries',noData:'No data for this period.',positive:'✅ The business is profitable. Gross margin is {margin}%; keep tracking expenses to protect net profit.',negative:'⚠️ Expenses exceed gross profit. Review operating expenses and pricing.',empty:'Add your first sale to get financial indicators.',operation:'Operations',date:'Date',newExpense:'New expense',description:'Description',category:'Category',amount:'Amount',cancel:'Cancel',save:'Save',paySalaryTitle:'Pay salary',employee:'Employee',salaryAmount:'Salary amount',categories:['Operations','Transport','Rent','Materials','Tax','Other'],savedExpense:'✅ Expense saved',missingEmployee:'Add an employee before paying a salary',requiredExpense:'Description and amount are required',requiredEmployee:'Employee and amount are required',savedSalary:'✅ Salary saved'},
  es:{title:'Salud financiera',summary:'Resumen financiero',today:'Hoy',month:'Este mes',all:'Todo',expenses:'Gastos',addExpense:'+ Gasto',payroll:'Nómina',paySalary:'+ Pagar salario',insights:'Indicadores para decisiones',revenue:'INGRESOS',expensesKpi:'GASTOS',paidSalary:'SALARIOS PAGADOS',netProfit:'BENEFICIO NETO',salesCount:'venta(s)',expenseCount:'registro(s)',payCount:'pago(s)',grossCost:'Costo de mercancía vendida',grossProfit:'Beneficio bruto',operatingExpenses:'Gastos operativos',salary:'Salarios',noData:'No hay datos para este período.',positive:'✅ El negocio es rentable. El margen bruto es {margin}%; sigue controlando los gastos para proteger el beneficio neto.',negative:'⚠️ Los gastos superan el beneficio bruto. Revisa los gastos operativos y los precios.',empty:'Añade tu primera venta para obtener indicadores financieros.',operation:'Operación',date:'Fecha',newExpense:'Nuevo gasto',description:'Descripción',category:'Categoría',amount:'Importe',cancel:'Cancelar',save:'Guardar',paySalaryTitle:'Pagar salario',employee:'Empleado',salaryAmount:'Importe del salario',categories:['Operación','Transporte','Alquiler','Materiales','Impuesto','Otro'],savedExpense:'✅ Gasto guardado',missingEmployee:'Añade un empleado antes de pagar un salario',requiredExpense:'Descripción e importe obligatorios',requiredEmployee:'Empleado e importe obligatorios',savedSalary:'✅ Salario guardado'}
};
function financeText(key){
  var lang=S.settings.language||'fr', pack=FINANCE_LABELS[lang]||FINANCE_LABELS.fr;
  return pack[key]||FINANCE_LABELS.fr[key]||key;
}

function setLanguage(lang){
  S.settings.language=LANGUAGE_PACKS[lang]?lang:'fr';
  applyLanguage();
  save();
}
function applyLanguage(){
  var lang=S.settings.language||'fr', pack=LANGUAGE_PACKS[lang]||LANGUAGE_PACKS.fr;
  document.documentElement.lang=lang;
  document.querySelectorAll('[data-i18n]').forEach(function(el){
    var key=el.getAttribute('data-i18n');
    if(pack[key]) el.textContent=pack[key];
  });
  document.querySelectorAll('[data-finance-i18n]').forEach(function(el){el.textContent=financeText(el.getAttribute('data-finance-i18n'));});
  document.querySelectorAll('[data-payment-i18n]').forEach(function(el){el.textContent=paymentText(el.getAttribute('data-payment-i18n'));});
  var period=document.getElementById('finance-period');
  if(period){period.options[0].textContent=financeText('today');period.options[1].textContent=financeText('month');period.options[2].textContent=financeText('all');}
  if(document.getElementById('view-finance')&&document.getElementById('view-finance').classList.contains('on')) renderFinance();
  var packCurrencies=pack.currencies||[];
  ['ob-cur','s-cur'].forEach(function(id){
    var select=document.getElementById(id);
    if(select) Array.prototype.forEach.call(select.options,function(option,index){if(packCurrencies[index]) option.textContent=packCurrencies[index];});
  });
  var shopInput=document.getElementById('ob-biz');
  if(shopInput) shopInput.placeholder=pack.shopPlaceholder;
  var langEls=document.querySelectorAll('#ob-lang,#s-lang');
  langEls.forEach(function(el){el.value=lang;});
}

var SECTOR_LABELS = {
  marche:'🛒 Marché / Épicerie',
  pharmacie:'💊 Pharmacie',
  electronique:'📱 Électronique',
  restaurant:'🍽️ Restaurant',
  store:'👗 Boutique / Mode',
  quincaillerie:'🔧 Quincaillerie',
  depot:'🏭 Dépôt / Grossiste',
  salon:'✂️ Salon / Beauté',
  service:'🛠️ Services / Réparation'
};
var SECTOR_CATS = {
  marche:['Épicerie','Boissons','Fruits & Légumes','Produits laitiers','Viandes','Condiments','Hygiène','Autres'],
  pharmacie:['Médicaments','Vitamines','Pansements','Hygiène','Bébé','Orthopédie','Parapharmacie','Autres'],
  electronique:['Smartphones','Accessoires','Ordinateurs','Audio/Vidéo','Réseaux','Câbles','Pièces détachées','Services'],
  restaurant:['Entrées','Plats principaux','Boissons','Desserts','Sandwiches','Petits-déjeuners','À emporter','Autres'],
  store:['Vêtements Femme','Vêtements Homme','Enfants','Chaussures','Accessoires','Sacs & Maroquinerie','Lingerie','Autres'],
  quincaillerie:['Matériaux','Quincaillerie','Peintures','Électricité','Plomberie','Outils','Ciment & Sable','Autres'],
  depot:['Alimentaire','Boissons','Hygiène & Beauté','Électroménager','Construction','Divers','En vrac','Autres'],
  salon:['Coiffure','Manucure','Soins visage','Épilation','Maquillage','Produits capillaires','Massages','Autres'],
  service:['Réparation smartphone','Réparation électro','Couture','Impression','Livraison','Informatique','Électricité','Autres']
};


var SECTOR_SEEDS = {
  marche:[
    {name:'Riz blanc 5lb',price:150,cost:100,stock:50,lowStock:5,category:'Épicerie'},
    {name:'Huile végétale 1L',price:400,cost:280,stock:20,lowStock:3,category:'Épicerie'},
    {name:'Haricots noirs 2lb',price:200,cost:140,stock:30,lowStock:5,category:'Épicerie'},
    {name:'Sel 1kg',price:50,cost:30,stock:100,lowStock:10,category:'Condiments'},
    {name:'Jus Tampico',price:75,cost:50,stock:48,lowStock:6,category:'Boissons'},
    {name:'Eau Culligan 5gal',price:500,cost:350,stock:20,lowStock:2,category:'Boissons'},
    {name:'Café Rebo',price:300,cost:200,stock:25,lowStock:5,category:'Boissons'},
    {name:'Maïs moulu',price:120,cost:80,stock:0,lowStock:5,category:'Épicerie'}
  ],
  pharmacie:[
    {name:'Paracétamol 500mg',price:50,cost:30,stock:200,lowStock:20,category:'Médicaments',dci:'Paracétamol',dosage:'500mg',forme:'Comprimé',ordo:false},
    {name:'Amoxicilline 500mg',price:120,cost:80,stock:150,lowStock:15,category:'Médicaments',dci:'Amoxicilline',dosage:'500mg',forme:'Gélule',ordo:true},
    {name:'Ibuprofène 400mg',price:80,cost:50,stock:180,lowStock:20,category:'Médicaments',dci:'Ibuprofène',dosage:'400mg',forme:'Comprimé',ordo:false},
    {name:'Vitamine C 1000mg',price:180,cost:120,stock:60,lowStock:10,category:'Vitamines',dci:'Acide ascorbique',dosage:'1000mg',forme:'Comprimé',ordo:false},
    {name:'Doliprane Sirop',price:250,cost:170,stock:40,lowStock:5,category:'Médicaments',dci:'Paracétamol',dosage:'100mg/mL',forme:'Sirop',ordo:false},
    {name:'Zinc 50mg',price:90,cost:60,stock:80,lowStock:10,category:'Vitamines',dci:'Zinc',dosage:'50mg',forme:'Comprimé',ordo:false}
  ],
  electronique:[
    {name:'Chargeur USB-C 20W',price:800,cost:500,stock:25,lowStock:3,category:'Accessoires'},
    {name:'Écouteurs Bluetooth',price:1500,cost:900,stock:15,lowStock:2,category:'Audio/Vidéo'},
    {name:'Câble HDMI 2m',price:600,cost:350,stock:20,lowStock:3,category:'Câbles'},
    {name:'Recharge Digicel 100',price:100,cost:95,stock:999,lowStock:0,category:'Services'},
    {name:'Powerbank 10000mAh',price:2500,cost:1600,stock:10,lowStock:2,category:'Accessoires'},
    {name:'Protège-écran iPhone',price:500,cost:300,stock:30,lowStock:5,category:'Accessoires'},
    {name:'Recharge Natcom 100',price:100,cost:92,stock:999,lowStock:0,category:'Services'},
    {name:'Câble USB-C 1m',price:300,cost:180,stock:40,lowStock:5,category:'Câbles'},
    {name:'Adaptateur HDMI',price:700,cost:420,stock:12,lowStock:2,category:'Accessoires'},
    {name:'Clé USB 32GB',price:900,cost:550,stock:18,lowStock:3,category:'Accessoires'},
    {name:'Batterie iPhone',price:1800,cost:1100,stock:8,lowStock:2,category:'Pièces détachées'},
    {name:'Écran Samsung A54',price:4500,cost:2800,stock:5,lowStock:1,category:'Pièces détachées'}
  ],
  restaurant:[
    {name:'Riz & Poulet',price:350,cost:180,stock:999,lowStock:0,category:'Plats principaux'},
    {name:'Griot + Bannann',price:400,cost:220,stock:999,lowStock:0,category:'Plats principaux'},
    {name:'Soda Coca-Cola',price:100,cost:60,stock:48,lowStock:6,category:'Boissons'},
    {name:'Eau minérale',price:75,cost:40,stock:60,lowStock:10,category:'Boissons'},
    {name:'Café noir',price:80,cost:30,stock:999,lowStock:0,category:'Boissons'},
    {name:'Sandwich poulet',price:200,cost:100,stock:20,lowStock:3,category:'Sandwiches'}
  ],
  store:[
    {name:'Robe casual',price:1800,cost:1100,stock:15,lowStock:2,category:'Vêtements Femme'},
    {name:'Jeans homme slim',price:2200,cost:1400,stock:12,lowStock:2,category:'Vêtements Homme'},
    {name:'T-shirt basique',price:600,cost:350,stock:40,lowStock:5,category:'Vêtements Homme'},
    {name:'Sneakers blanc',price:3500,cost:2200,stock:8,lowStock:2,category:'Chaussures'},
    {name:'Sandales femme',price:1500,cost:900,stock:10,lowStock:2,category:'Chaussures'},
    {name:'Sac à main',price:2800,cost:1800,stock:7,lowStock:1,category:'Sacs & Maroquinerie'}
  ],
  quincaillerie:[
    {name:'Ciment Portland 50kg',price:1200,cost:850,stock:50,lowStock:10,category:'Ciment & Sable'},
    {name:'Barre de fer 10mm',price:800,cost:550,stock:30,lowStock:5,category:'Matériaux'},
    {name:'Peinture blanc 4L',price:1800,cost:1200,stock:20,lowStock:3,category:'Peintures'},
    {name:'Câble électrique 2.5mm',price:150,cost:90,stock:200,lowStock:30,category:'Électricité'},
    {name:'Marteau 500g',price:600,cost:380,stock:15,lowStock:3,category:'Outils'},
    {name:'Robinet mélangeur',price:1500,cost:950,stock:10,lowStock:2,category:'Plomberie'}
  ],
  depot:[
    {name:'Huile végétale 20L',price:4500,cost:3200,stock:20,lowStock:3,category:'Alimentaire'},
    {name:'Farine blé 25kg',price:2800,cost:2000,stock:15,lowStock:3,category:'Alimentaire'},
    {name:'Riz importé 50kg',price:5500,cost:4000,stock:25,lowStock:5,category:'Alimentaire'},
    {name:'Sucre blanc 25kg',price:3200,cost:2300,stock:18,lowStock:3,category:'Alimentaire'},
    {name:'Savon lessive 10kg',price:1800,cost:1200,stock:30,lowStock:5,category:'Hygiène & Beauté'},
    {name:'Eau minérale (carton 24)',price:700,cost:450,stock:50,lowStock:10,category:'Boissons'}
  ],
  salon:[
    {name:'Coupe femme',price:500,cost:200,stock:999,lowStock:0,category:'Coiffure'},
    {name:'Coupe homme',price:300,cost:100,stock:999,lowStock:0,category:'Coiffure'},
    {name:'Tresse',price:1500,cost:500,stock:999,lowStock:0,category:'Coiffure'},
    {name:'Manucure',price:600,cost:150,stock:999,lowStock:0,category:'Manucure'},
    {name:'Coloration',price:2000,cost:800,stock:999,lowStock:0,category:'Coiffure'},
    {name:'Shampooing',price:400,cost:100,stock:30,lowStock:5,category:'Produits capillaires'}
  ],
  service:[
    {name:'Réparation écran',price:2500,cost:1500,stock:10,lowStock:2,category:'Réparation smartphone'},
    {name:'Changement batterie',price:1500,cost:800,stock:15,lowStock:3,category:'Réparation smartphone'},
    {name:'Déverrouillage',price:1000,cost:200,stock:999,lowStock:0,category:'Réparation smartphone'},
    {name:'Impression A4',price:25,cost:8,stock:500,lowStock:50,category:'Impression'},
    {name:'Impression couleur',price:75,cost:25,stock:200,lowStock:30,category:'Impression'},
    {name:'Réparation PC',price:3000,cost:1000,stock:999,lowStock:0,category:'Informatique'}
  ]
};

function removeLegacyCredentials(data){
  if(!data||typeof data!=='object') return;
  delete data.employees;
  delete data.owner_password;
  if(data.settings&&typeof data.settings==='object'){
    delete data.settings.ownerPassword;
    delete data.settings.owner_password;
  }
}
function businessCacheKey(userId,businessId){
  return 'konektem_app_'+encodeURIComponent(userId)+'_'+encodeURIComponent(businessId);
}
function resetAppState(){
  var language=S.settings&&S.settings.language||'fr';
  S=JSON.parse(JSON.stringify(CLEAN_START_STATE));
  S.settings.language=language;
}
function clearLegacyCredentialStorage(){
  try{localStorage.removeItem('konektem_user');}
  catch(error){console.warn('[Team] Could not remove legacy local credentials.');}
  try{
    for(var i=localStorage.length-1;i>=0;i--){
      var key=localStorage.key(i);
      if(key!=='konektem_app'&&key.indexOf('konektem_app_')!==0) continue;
      var raw=localStorage.getItem(key);
      if(!raw) continue;
      try{
        var data=JSON.parse(raw);
        removeLegacyCredentials(data);
        localStorage.setItem(key,JSON.stringify(data));
      }catch(error){console.warn('[Team] Could not clean legacy local data:',key);}
    }
  }catch(error){}
}
function save(){
  removeLegacyCredentials(S);
  try{
    var key=AUTH_USER_ID&&CURRENT_BIZ_ID?businessCacheKey(AUTH_USER_ID,CURRENT_BIZ_ID):'konektem_app';
    localStorage.setItem(key,JSON.stringify(S));
  }catch(e){}
}
function load(){
  ['kays_v2','kays_v3','kes_ayisyen','kes_ayisyen_v2','konektem_v1'].forEach(function(k){
    try{localStorage.removeItem(k);}catch(e){}
  });
  clearLegacyCredentialStorage();
  var cached=AUTH_USER_ID&&typeof readCachedMembership==='function'?readCachedMembership():null;
  var key=cached?businessCacheKey(AUTH_USER_ID,cached.business_id):'konektem_app';
  var d=AUTH_USER_ID&& !cached ? null : localStorage.getItem(key);
  if(d){ try{ var p=JSON.parse(d); removeLegacyCredentials(p); S=Object.assign({},S,p); }catch(e){} }
  if(AUTH_USER_ID&&!cached){
    try{
      var legacy=localStorage.getItem('konektem_app');
      if(legacy) LEGACY_LOCAL_DATA=JSON.parse(legacy);
    }catch(e){}
  }
  if(!S.connections) S.connections=[];
  if(!S.clients) S.clients=[];
  if(!S.tickets) S.tickets=[];
  if(!S.csvBuf) S.csvBuf=[];
  S.activeCat='';
  if(!S.settings.currency) S.settings.currency='HTG';
  var globalLanguage='';
  try{globalLanguage=localStorage.getItem('konektem_language')||'';}catch(e){}
  if(globalLanguage&&LANGUAGE_PACKS[globalLanguage]) S.settings.language=globalLanguage;
  if(!S.fournisseurs) S.fournisseurs=[];
  if(!S.achats)       S.achats=[];
  if(!S.depenses)     S.depenses=[];
  if(!S.payroll)      S.payroll=[];
  if(!S.retraits)     S.retraits=[];
  if(!S.settings.hasOwnProperty('minNetMargin')) S.settings.minNetMargin=20;
  if(!S.settings.hasOwnProperty('maxOwnerWithdrawalPct')) S.settings.maxOwnerWithdrawalPct=30;
  if(!S.settings.hasOwnProperty('askLogin')) S.settings.askLogin=false;
  if(!S.settings.hasOwnProperty('askLoginAlways')) S.settings.askLoginAlways=false;
}
function uid(){ return Date.now().toString(36)+Math.random().toString(36).substr(2,5); }
function fmt(n){ return Number(n).toLocaleString('fr-HT')+' '+(S.settings.currency||'HTG'); }

// ════════════════════════════════════════
// SYSTÈME ESSAI & PREMIUM
// ════════════════════════════════════════

function isPremium(){ return S.settings.plan==='premium'; }

function isTrialExpired(){
  if(isPremium()) return false;
  if(!S.settings.trialStart) return false;
  var diff=Math.floor((Date.now()-new Date(S.settings.trialStart).getTime())/86400000);
  return diff >= TRIAL_DAYS;
}

function trialDaysLeft(){
  if(!S.settings.trialStart) return TRIAL_DAYS;
  var diff=Math.floor((Date.now()-new Date(S.settings.trialStart).getTime())/86400000);
  return Math.max(0,TRIAL_DAYS-diff);
}

function checkTrialOnStart(){
  if(isPremium()) return;
  if(isTrialExpired()) showExpiredWall();
}

function showExpiredWall(){
  if(document.getElementById('expired-wall')) return;
  var wall = document.createElement('div');
  wall.id  = 'expired-wall';
  // Bloke tout evènman klike anba — kliyan pa ka bypass
  wall.style.cssText = 'position:fixed;inset:0;z-index:2000;background:linear-gradient(135deg,#0D1F2D,#0a2e1a);display:flex;align-items:center;justify-content:center;padding:20px;';
  wall.addEventListener('click', function(e){ e.stopPropagation(); });

  var prix = PRIX_MENSUEL || 2500;
  var inner = document.createElement('div');
  inner.style.cssText = 'background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);border-radius:20px;padding:32px;width:100%;max-width:380px;text-align:center;';

  // Header
  var h = document.createElement('div');
  h.innerHTML = '<div style="font-size:50px;margin-bottom:14px;">⏰</div>'
    + '<div style="font-family:Syne,sans-serif;font-size:22px;font-weight:800;color:#fff;margin-bottom:10px;">Essai termine</div>'
    + '<div style="font-size:13px;color:rgba(255,255,255,.5);margin-bottom:20px;line-height:1.6;">Votre periode d essai de '+TRIAL_DAYS+' jours est termine.<br>Passez au Premium pour continuer a utiliser Konektem.</div>';

  // Bouton peman
  var btn = document.createElement('button');
  btn.id = 'expired-pay-btn';
  btn.style.cssText = 'width:100%;padding:15px;border:none;border-radius:10px;background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff;font-family:sans-serif;font-size:15px;font-weight:800;cursor:pointer;margin-bottom:10px;';
  btn.textContent = '⭐ Pase Premium — Peye ak 4Poch';
  btn.onclick = function(e){
    e.stopPropagation();
    wall.style.display = 'none';
    document.body.style.overflow = '';
    S.selPlanId = 'mensuel';
    showPremium();
  };

  // Note peman
  var note = document.createElement('div');
  note.style.cssText = 'font-size:12px;color:rgba(255,255,255,.3);margin-top:4px;';
  note.textContent = '💳 Peman sekirize atravè 4Poch Gateway';

  inner.appendChild(h);
  inner.appendChild(btn);
  inner.appendChild(note);
  wall.appendChild(inner);
  document.body.appendChild(wall);

  // Bloke scroll anba
  document.body.style.overflow = 'hidden';
}

function checkArticleLimit(){
  if(isPremium()) return true;
  if(isTrialExpired()){ showExpiredWall(); return false; }
  if(S.products.length>=TRIAL_LIMIT_ARTICLES){ showPremium(); notif('Limite essai atteinte — passez Premium !','err'); return false; }
  return true;
}

function checkSaleLimit(){
  if(isPremium()) return true;
  if(isTrialExpired()){ showExpiredWall(); return false; }
  if(S.sales.length>=TRIAL_LIMIT_SALES){ showPremium(); notif('Limite essai atteinte — passez Premium !','err'); return false; }
  return true;
}

function showLimitWall(type){
  showPremium();
  notif('Limite essai atteinte !','err');
}

function updateTrialBar(){
  var bar = document.getElementById('trial-bar');
  if(!bar) return;
  // Premium → cacher complètement
  if(isPremium()){ bar.classList.add('hidden'); return; }
  // Essai non démarré → cacher
  if(!S.settings.trialStart){ bar.classList.add('hidden'); return; }
  // Essai expiré → rouge
  if(isTrialExpired()){
    bar.classList.remove('hidden');
    bar.style.background='linear-gradient(90deg,#fee2e2,#fecaca)';
    document.getElementById('trial-days-txt').innerHTML='<span style="color:#991b1b;font-weight:800;">Essai expiré</span>';
    document.getElementById('trial-fill').style.width='0%';
    return;
  }
  // Essai actif → afficher avec compteur
  bar.classList.remove('hidden');
  bar.style.background='';
  var days = trialDaysLeft();
  document.getElementById('trial-days-txt').textContent=days+' jour'+(days>1?'s':'')+' restant'+(days>1?'s':'');
  var pct = Math.round((days/TRIAL_DAYS)*100);
  document.getElementById('trial-fill').style.width=pct+'%';
  if(pct<30) document.getElementById('trial-fill').style.background='linear-gradient(90deg,#ef4444,#f87171)';
  else document.getElementById('trial-fill').style.background='linear-gradient(90deg,var(--gold),#fbbf24)';
}

function showPremium(){
  if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}
  document.getElementById('premMov').classList.add('show');
}

function selPlan(el,id,txt){
  if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}
  document.querySelectorAll('.pm-plan').forEach(function(p){p.classList.remove('sel');});
  el.classList.add('sel'); S.selPlanId=id; S.selPlanTxt=txt;
  var fourPochBtn=document.getElementById('4poch-btn');
  if(fourPochBtn && !fourPochBtn.disabled) fourPochBtn.textContent='Peye '+txt+' ak 4Poch';
}

// ════════════════════════════════════════
// CONFIG PEMAN — Mete done reyèl ou ici
// ════════════════════════════════════════
var MONCASH_NUM  = '+50948868964'; // ← Remplace ak nimewo MonCash ou
var NATCASH_NUM  = '+50940683108'; // ← Nimewo Natcash
var WHATSAPP_NUM = '+50948868964';    // ← Remplace ak nimewo WhatsApp ou
var PRIX_MENSUEL = 20;
var PRIX_ANNUEL  = 100;

function getCurrentUserEmail(){
  return (S.userEmail || AUTH_USER_EMAIL || '').trim();
}
function getSessionUserEmail(){
  return getCurrentUserEmail();
}
function requireAuthSession(){
  if(!AUTH_ACCESS_TOKEN || !AUTH_USER_ID || !CURRENT_MEMBERSHIP || CURRENT_MEMBERSHIP.active!==true){
    clearAuthSession();
    window.location.replace('index.html');
    return false;
  }
  return true;
}
function appAuthHeaders(){
  return {'apikey':SUPA_KEY_APP,'Authorization':'Bearer '+(AUTH_ACCESS_TOKEN||SUPA_KEY_APP),'Content-Type':'application/json'};
}
function refreshAuthSession(){
  if(!AUTH_REFRESH_TOKEN) return Promise.reject(new Error('Votre session doit être renouvelée. Reconnectez-vous.'));
  return fetch(SUPA_URL_APP+'/auth/v1/token?grant_type=refresh_token',{
    method:'POST',
    headers:{'apikey':SUPA_KEY_APP,'Content-Type':'application/json'},
    body:JSON.stringify({refresh_token:AUTH_REFRESH_TOKEN})
  }).then(function(response){
    return response.json().then(function(data){
      if(!response.ok || !data.access_token) throw new Error(data.error_description||data.msg||'Impossible de renouveler la session.');
      AUTH_ACCESS_TOKEN=data.access_token;
      AUTH_REFRESH_TOKEN=data.refresh_token||AUTH_REFRESH_TOKEN;
      AUTH_USER_ID=data.user&&data.user.id||((decodeJwtPayload(data.access_token)||{}).sub||AUTH_USER_ID);
      AUTH_USER_EMAIL=(data.user&&data.user.email)||AUTH_USER_EMAIL;
      saveAuthSessionToStorage();
      return true;
    });
  });
}
function ensureAuthSession(){
  if(!AUTH_ACCESS_TOKEN) return Promise.reject(new Error('Connexion requise.'));
  var payload=decodeJwtPayload(AUTH_ACCESS_TOKEN);
  var expiresAt=payload&&Number(payload.exp||0)*1000||0;
  if(expiresAt>Date.now()+60000) return Promise.resolve(true);
  return refreshAuthSession();
}
function appSupabaseFetch(url,options){
  options=options||{};
  return ensureAuthSession().then(function(){
    options.headers=Object.assign({},options.headers||{},appAuthHeaders());
    return fetch(url,options);
  });
}
function roleToUiRole(role){
  return ({owner:'proprio',manager:'gerant',cashier:'caissier',seller:'vendeur'})[role]||'';
}
function applyMembership(member,offline){
  CURRENT_MEMBERSHIP=member;
  CURRENT_BIZ_ID=member.business_id;
  AUTH_USER_ID=member.user_id;
  S.settings.businessId=member.business_id;
  S.settings.cashier=member.name;
  S.userEmail=member.email||AUTH_USER_EMAIL;
  applyRoleRestrictions(roleToUiRole(member.role));
  try{
    localStorage.setItem('konektem_membership',JSON.stringify({
      business_id:member.business_id,user_id:member.user_id,email:member.email,
      name:member.name,role:member.role,active:member.active===true,
      cached_at:new Date().toISOString()
    }));
  }catch(error){}
}
function readCachedMembership(){
  try{
    var cached=JSON.parse(localStorage.getItem('konektem_membership')||'null');
    if(cached&&cached.active===true&&cached.user_id===AUTH_USER_ID&&cached.business_id&&roleToUiRole(cached.role)) return cached;
  }catch(error){}
  return null;
}
function loadMembershipCache(member){
  resetAppState();
  var scoped=localStorage.getItem(businessCacheKey(member.user_id,member.business_id));
  var data=null;
  if(scoped){
    try{data=JSON.parse(scoped);}catch(error){console.warn('[Storage] Saved business data could not be parsed.');}
  }else if(member.role==='owner'&&LEGACY_LOCAL_DATA
      &&LEGACY_LOCAL_DATA.settings
      &&LEGACY_LOCAL_DATA.settings.businessId===member.business_id){
    data=LEGACY_LOCAL_DATA;
  }
  if(data&&typeof data==='object'){
    removeLegacyCredentials(data);
    S=Object.assign({},S,data);
    if(!S.settings) S.settings={};
  }
}
function bootstrapMembership(){
  if(!AUTH_USER_ID) return Promise.reject(new Error('Session Konektem invalide.'));
  var url=SUPA_URL_APP+'/rest/v1/team_members?select=business_id,user_id,email,name,role,active&user_id=eq.'
    +encodeURIComponent(AUTH_USER_ID)+'&active=eq.true&order=created_at.asc';
  function fetchMemberships(){
    return appSupabaseFetch(url).then(function(response){
      if(!response.ok) throw new Error('Chargement de l’équipe impossible ('+response.status+').');
      return response.json();
    });
  }
  return fetchMemberships().then(function(members){
    if(Array.isArray(members)&&members.length) return members;
    return appSupabaseFetch(SUPA_URL_APP+'/rest/v1/rpc/claim_legacy_businesses',{
      method:'POST',body:JSON.stringify({})
    }).then(function(response){
      if(!response.ok) throw new Error('Impossible de rattacher votre ancienne boutique ('+response.status+').');
      return fetchMemberships();
    });
  }).then(function(members){
    if(!Array.isArray(members)||!members.length){
      CURRENT_MEMBERSHIP=null;
      localStorage.removeItem('konektem_membership');
      return null;
    }
    var currentId=localStorage.getItem('konektem_current_biz')||'';
    var member=members.find(function(item){return item.business_id===currentId;})||members[0];
    loadMembershipCache(member);
    applyMembership(member,false);
    localStorage.setItem('konektem_current_biz',member.business_id);
    var bizUrl=SUPA_URL_APP+'/rest/v1/konektem_businesses?id=eq.'+encodeURIComponent(member.business_id)
      +'&select=id,bizname,secteur,currency,plan,status,trial_start,settings_json';
    return appSupabaseFetch(bizUrl).then(function(response){
      if(!response.ok) throw new Error('Chargement de la boutique impossible ('+response.status+').');
      return response.json();
    }).then(function(rows){
      if(rows&&rows[0]){
        var business=rows[0];
        S.settings.bizname=business.bizname||S.settings.bizname;
        S.settings.sector=business.secteur||S.settings.sector;
        S.settings.currency=business.currency||S.settings.currency;
        S.settings.plan=business.plan||S.settings.plan;
        S.settings.trialStart=business.trial_start||S.settings.trialStart;
        S.settings.onboardingDone=true;
        var settings=business.settings_json;
        if(typeof settings==='string'){try{settings=JSON.parse(settings);}catch(error){settings={};}}
        if(settings&&typeof settings==='object') S.settings=Object.assign({},S.settings,settings);
      }
        S.settings.businessId=member.business_id;
        S.settings.cashier=member.name;
        save();
      startAttendanceLog(member.name, member.role, 'in');
      refreshPushNotificationStatus();
      return member;
    });
  }).catch(function(error){
    var cached=readCachedMembership();
    var networkFailure=error&&(
      error.name==='TypeError'
      ||(!navigator.onLine)
      ||/failed to fetch|networkerror/i.test(error.message||'')
    );
    if(cached&&networkFailure){
      applyMembership(cached,true);
      return cached;
    }
    throw error;
  });
}

function do4Poch(triggerButton){
  var lockedPaymentStatus=triggerButton&&document.getElementById('locked-payment-status');
  if(!can('settings')||!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.role!=='owner'){
    if(lockedPaymentStatus)
      lockedPaymentStatus.textContent='Se pwopriyetè boutik la sèlman ki ka fè peman sa a.';
    notif('Se pwopriyetè biznis la sèlman ki ka achte oswa renouvle Premium.','err');
    return;
  }
  var plan=S.selPlanId||'mensuel';
  var btn=triggerButton||document.getElementById('4poch-btn');
  if(lockedPaymentStatus) lockedPaymentStatus.textContent='Koneksyon ak 4Poch...';
  if(btn){btn.disabled=true;btn.textContent='⏳ Koneksyon ak 4Poch...';}
  ensureAuthSession().then(function(){
    return fetch('/.netlify/functions/4poch-payment',{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'Authorization':'Bearer '+AUTH_ACCESS_TOKEN
      },
      body:JSON.stringify({
        plan:plan,
        businessId:CURRENT_BIZ_ID
      })
    });
  }).then(function(response){
    return response.text().then(function(text){
      var data={};
      try{data=text?JSON.parse(text):{};}catch(error){}
      if(!response.ok) throw new Error(data.error||'4Poch pa disponib kounye a.');
      return data;
    });
  }).then(function(data){
    if(data.success&&data.redirectUrl){
      window.location.href=data.redirectUrl;
      return;
    }
    throw new Error(data.error||'4Poch pa retounen lyen peman an.');
  }).catch(function(error){
    if(btn){
      btn.disabled=false;
      btn.textContent='Peye '+(plan==='annuel'?'100 USD/an':'20 USD/mwa')+' ak 4Poch';
    }
    if(lockedPaymentStatus)
      lockedPaymentStatus.textContent=error.message||'4Poch pa disponib kounye a.';
    notif(error.message||'4Poch pa disponib kounye a.','err');
  });
}

function doPayPal(){
  if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}
  var plan = S.selPlanId || 'mensuel';
  var prix = plan === 'annuel' ? PRIX_ANNUEL : PRIX_MENSUEL;
  var email = getCurrentUserEmail();
  var btn = document.getElementById('paypal-btn');
  if(!email){ notif('Konekte ak yon email anvan ou peye ak PayPal.', 'err'); return; }
  if(btn){ btn.disabled = true; btn.textContent = '⏳ Koneksyon PayPal...'; }
  fetch('/.netlify/functions/paypal-payment', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ email: email, plan: plan, amount: prix })
  }).then(function(r){
    return r.text().then(function(text){
      var data = null;
      try{ data = text ? JSON.parse(text) : null; }catch(e){}
      if(!data) throw new Error('PayPal bezwen kouri sou Netlify. Ou pa ka lanse peman an ak Live Server localhost la.');
      if(!r.ok) throw new Error(data.error || 'PayPal pa disponib kounye a.');
      return data;
    });
  }).then(function(data){
    if(data.success && data.redirectUrl){ window.location.href = data.redirectUrl; return; }
    throw new Error(data.error || 'PayPal pa disponib');
  }).catch(function(err){
    if(btn){ btn.disabled = false; btn.textContent = '🅿️ Peye ak PayPal'; }
    notif(err.message || 'PayPal pa disponib kounye a.', 'err');
  });
}

function doPremium(){
  do4Poch();
}

function resetPmBtn(plan, prix){
  var pmBtn = document.getElementById('pm-btn');
  if(!pmBtn) return;
  pmBtn.disabled = false;
  pmBtn.style.opacity = '1';
  var txt = (plan==='annuel') ? '100 USD/an' : '20 USD/mois';
  pmBtn.textContent = 'Activer Premium — ' + txt + ' →';
}

function showPayLoading(plan, prix, unite){
  var old = document.getElementById('pay-loading-mov');
  if(old) old.remove();
  var mov = document.createElement('div');
  mov.id = 'pay-loading-mov';
  mov.style.cssText = 'position:fixed;inset:0;z-index:600;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;';
  mov.innerHTML = '<div style="text-align:center;color:#fff;">'
    + '<div style="width:48px;height:48px;border:3px solid rgba(34,197,94,.3);border-top-color:#22c55e;border-radius:50%;animation:spin .8s linear infinite;margin:0 auto 16px;"></div>'
    + '<div style="font-size:16px;font-weight:700;margin-bottom:6px;">Koneksyon MonCash...</div>'
    + '<div style="font-size:13px;color:rgba(255,255,255,.5);">Tanpri tann yon moman</div>'
    + '</div>';
  document.body.appendChild(mov);
}

function closePayLoading(){
  var el = document.getElementById('pay-loading-mov');
  if(el) el.remove();
}

function showManualPayModal(plan, prix, unite){
  do4Poch();
  return;
  setTimeout(function(){
    var old = document.getElementById('pay-step-mov');
    if(old) old.remove();

    var mov = document.createElement('div');
    mov.id  = 'pay-step-mov';
    // z-index 3000 — anwo tout lòt modal, pa ka fèmen ak klik deyò
    mov.style.cssText = 'position:fixed;inset:0;z-index:3000;background:rgba(0,0,0,.92);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;';

    // Enrejistre peman an atant nan Supabase
    var userEmail = getCurrentUserEmail();
    if(userEmail){ recordPaymentIntent(plan, prix); }

    var inner = document.createElement('div');
    inner.style.cssText = 'background:#0a1f14;border:1px solid rgba(34,197,94,.35);border-radius:18px;padding:26px;width:100%;max-width:400px;position:relative;';

    // PAS DE BOUTON FERMER — kliyan OBLIJE peye pou jwenn aksè
    // (Sèlman si pa gen expired wall — janm yon nouvo fonksyon ka pase onClose callback)
    var btnX = document.createElement('button');
    btnX.style.cssText = 'position:absolute;top:12px;right:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:rgba(255,255,255,.3);width:28px;height:28px;border-radius:50%;cursor:default;font-size:15px;pointer-events:none;opacity:0.3;';
    btnX.textContent = '✕';
    btnX.title = 'Paiement requis pour continuer';
    // btnX.onclick = closePay;  // DESAKTIVE — pa ka fèmen

    // Header
    var hdr = document.createElement('div');
    hdr.style.cssText = 'text-align:center;margin-bottom:22px;';
    hdr.innerHTML = '<div style="font-size:36px;margin-bottom:8px;">📱</div>'
      + '<div style="font-size:18px;font-weight:800;color:#fff;margin-bottom:4px;">Payer via MonCash ou Natcash</div>'
      + '<div style="font-size:13px;color:rgba(255,255,255,.5);">Plan : <strong style="color:#86efac;">'+prix+' '+unite+'</strong></div>';

    // ── SECTION 1: Enstriksyon MonCash ──
    var sec1 = document.createElement('div');
    sec1.style.cssText = 'border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:14px;margin-bottom:10px;';
    sec1.innerHTML = '<div style="font-size:11px;font-weight:700;color:#4ade80;letter-spacing:.6px;margin-bottom:12px;">① VOYE PEMAN NAN MONCASH OSWA NATCASH</div>'
      + '<div style="font-size:13px;color:rgba(255,255,255,.85);line-height:2;">'
      + '1. Ouvri app <strong style="color:#fff;">MonCash oswa Natcash</strong><br>'
      + '2. Klike <strong style="color:#fbbf24;">Envoyer de largent</strong><br>'
      + '3. MonCash : <strong style="color:#4ade80;">'+MONCASH_NUM+'</strong><br>'
      + '4. Natcash : <strong style="color:#4ade80;">'+NATCASH_NUM+'</strong><br>'
      + '5. Montan : <strong style="color:#fbbf24;font-size:16px;">'+prix+' USD</strong>'
      + '</div>';

    // ── SECTION 2: Voye screenshot WhatsApp ──
    var waMsg = 'Bonjour RIVAYO-TECH, mwen voye ' + prix + ' USD sou MonCash pou plan ' + plan + '. Screenshot nan attachment la.';
    var waUrl = 'https://wa.me/' + WHATSAPP_NUM + '?text=' + encodeURIComponent(waMsg);
    var sec2 = document.createElement('div');
    sec2.style.cssText = 'border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:14px;margin-bottom:10px;';
    var waBtn = document.createElement('a');
    waBtn.href = waUrl;
    waBtn.target = '_blank';
    waBtn.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;background:#25D366;border-radius:8px;color:#fff;font-weight:800;font-size:14px;text-decoration:none;';
    waBtn.textContent = '② Voye screenshot sou WhatsApp';
    waBtn.onclick = function(){
    recordPaymentIntent(plan, prix);
    var bizname = S.settings.bizname || '';
    var email = getCurrentUserEmail();
    var msg = '💳 *PEMAN KONEKTEM — ' + (plan==='mensuel'?'MENSUEL':'ANNUEL') + '*\n\n'
      + '👤 Boutique: ' + bizname + '\n'
      + '📧 Email: ' + email + '\n'
      + '💰 Montan: ' + prix + ' USD\n'
      + '📅 Dat: ' + new Date().toLocaleString('fr-FR') + '\n\n'
      + '✅ Mwen fèk voye peman MonCash/Natcash la. Screenshot konfirmasyon atache.';
    window.open('https://wa.me/50948868964?text=' + encodeURIComponent(msg), '_blank');
  };
    var sec2lbl = document.createElement('div');
    sec2lbl.style.cssText = 'font-size:11px;font-weight:700;color:#4ade80;letter-spacing:.6px;margin-bottom:10px;';
    sec2lbl.textContent = '② VOYE SCREENSHOT BA NOU';
    var sec2sub = document.createElement('div');
    sec2sub.style.cssText = 'font-size:12px;color:rgba(255,255,255,.45);margin-bottom:10px;line-height:1.5;';
    sec2sub.textContent = 'Apre peman, voye screenshot konfimasyon MonCash ou sou WhatsApp pou nou verifye:';
    sec2.appendChild(sec2lbl);
    sec2.appendChild(sec2sub);
    sec2.appendChild(waBtn);

    // ── SECTION 3: Kòd aktivasyon ──
    var sec3 = document.createElement('div');
    sec3.style.cssText = 'border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:14px;';
    sec3.innerHTML = '<div style="font-size:11px;font-weight:700;color:#4ade80;letter-spacing:.6px;margin-bottom:8px;">③ ANTRE KÒD AKTIVASYON OU</div>'
      + '<div style="font-size:12px;color:rgba(255,255,255,.45);margin-bottom:10px;line-height:1.5;">Apre nou verifye peman, nou voye kòd ba ou sou WhatsApp (ex: PREM-A3X7)</div>'
      + '<div style="display:flex;gap:8px;">'
      + '<input id="act-inp" placeholder="PREM-XXXX" maxlength="9" autocapitalize="characters" style="flex:1;background:rgba(255,255,255,.07);border:1.5px solid rgba(255,255,255,.15);border-radius:8px;padding:11px 12px;color:#fff;font-size:15px;font-family:monospace;outline:none;text-transform:uppercase;letter-spacing:2px;" oninput="this.value=this.value.toUpperCase();">'
      + '<button id="act-btn" onclick="verifyCode()" style="padding:10px 18px;border:none;border-radius:8px;background:#22c55e;color:#fff;font-weight:800;cursor:pointer;font-size:14px;white-space:nowrap;">Valide</button>'
      + '</div>'
      + '<div id="code-result" style="margin-top:8px;font-size:13px;display:none;padding:8px 10px;border-radius:6px;"></div>';

    inner.appendChild(btnX);
    inner.appendChild(hdr);
    inner.appendChild(sec1);
    inner.appendChild(sec2);
    inner.appendChild(sec3);
    mov.appendChild(inner);
    // Klik deyò DEZAKTIVE — pa ka bypass modal peman
    mov.addEventListener('click', function(e){
      e.preventDefault();
      e.stopPropagation();
      // Pa fèmen — kliyan oblije peye
    });
    document.body.appendChild(mov);

    setTimeout(function(){ var inp=document.getElementById('act-inp'); if(inp) inp.focus(); }, 300);
  }, 150);
}


// ── Enrejistre entansyon peman nan Supabase ──
function recordPaymentIntent(plan, montant){
  if(!can('settings')||!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.role!=='owner')
    return Promise.reject(new Error('Seul le propriétaire peut enregistrer un paiement.'));
  return appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_payments',{
    method:'POST',headers:{'Prefer':'return=minimal'},
    body:JSON.stringify({
      user_email:getCurrentUserEmail(),plan:plan,amount:montant,
      method:'MonCash',status:'pending',created_at:new Date().toISOString()
    })
  }).then(function(response){
    if(!response.ok)throw new Error('Enregistrement du paiement refusé ('+response.status+').');
    return true;
  }).catch(function(error){
    notif('❌ '+error.message,'err');
    return false;
  });
}

function closePay(){
  var el = document.getElementById('pay-step-mov');
  if(el){ el.style.opacity='0'; setTimeout(function(){ if(el.parentNode) el.remove(); }, 200); }
}

function closeAllMov(){
  closeMov('premMov');
  closePay();
}

// ── VERIFIKASYON KÒD ──
function verifyCode(){
  var inp = document.getElementById('act-inp');
  var res = document.getElementById('code-result');
  var btn = document.getElementById('act-btn');
  if(!inp || !res) return;
  var code = inp.value.trim().toUpperCase().replace(/\s/g,'');

  // Valide fòma: PREM-XXXX (9 chars) oswa 8 chars minimòm
  if(!code || code.length < 7){
    showCodeResult('err', 'Antre kòd ou (egzanp: PREM-A3X7)');
    return;
  }

  showCodeResult('loading', '⏳ Verifikasyon en cours...');
  if(btn){ btn.disabled=true; btn.textContent='...'; }

  if(!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.role!=='owner'){
    if(btn){btn.disabled=false;btn.textContent='Valide';}
    showCodeResult('err','Se sèlman pwopriyetè a ki ka aktive plan boutik la.');
    return;
  }
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/rpc/redeem_team_premium_code',{
    method:'POST',
    body:JSON.stringify({p_business_id:CURRENT_BIZ_ID,p_code:code})
  }).then(function(response){
    return response.text().then(function(body){
      if(!response.ok)throw new Error('Kòd la pa valab, ekspire, oswa deja itilize.');
      return body?JSON.parse(body):{};
    });
  }).then(function(result){
    if(btn){btn.disabled=false;btn.textContent='Valide';}
    activatePremium(code,result.plan||'mensuel');
  }).catch(function(error){
    if(btn){btn.disabled=false;btn.textContent='Valide';}
    showCodeResult('err',error.message);
  });
}

function showCodeResult(type, msg){
  var res = document.getElementById('code-result');
  if(!res) return;
  res.style.display = 'block';
  if(type==='loading'){
    res.style.background = 'rgba(255,255,255,.05)';
    res.style.color = 'rgba(255,255,255,.5)';
  } else if(type==='err'){
    res.style.background = 'rgba(239,68,68,.12)';
    res.style.color = '#fca5a5';
  } else {
    res.style.background = 'rgba(34,197,94,.12)';
    res.style.color = '#86efac';
  }
  res.textContent = msg;
}

function verifyCodeLocal(code){
  var valid = S.settings.validCodes || [];
  return valid.indexOf(code) > -1;
}

function activatePremium(code, planRecu){
  S.settings.plan = 'premium';
  S.settings.premiumPlan = planRecu || 'mensuel';
  S.settings.premiumDate = new Date().toISOString();
  S.settings.premiumCode = code;
  S.settings.validCodes = (S.settings.validCodes||[]).filter(function(c){ return c!==code; });
  save();

  closePay();
  var wall = document.getElementById('expired-wall');
  if(wall) wall.remove();
  document.getElementById('trial-bar').classList.add('hidden');
  notif('🎉 Premium aktivé ! Tout aksè lib.','ok');
}

// ── FONKSYON ADMIN (itilize nan konsòl) ──
function addValidCode(code){
  if(!S.settings.validCodes) S.settings.validCodes=[];
  code=code.toUpperCase();
  if(S.settings.validCodes.indexOf(code)===-1){
    S.settings.validCodes.push(code); save();
    console.log('✅ Kòd ajoute:', code);
  }
}
function listCodes(){ console.table(S.settings.validCodes||[]); }
function removeCode(code){
  S.settings.validCodes=(S.settings.validCodes||[]).filter(function(c){return c!==code;});
  save(); console.log('🗑️ Kòd retire:', code);
}

// ── METE A JOU AFICHAJ PRI ──
function updatePriceDisplay(){
  var fmtPri = function(n){ return n.toLocaleString('fr-HT'); };
  // premMov — plan cards
  var planMens = document.querySelector('.pm-plan[onclick*="mensuel"] .pm-pprice');
  var planAnn  = document.querySelector('.pm-plan[onclick*="annuel"] .pm-pprice');
  if(planMens) planMens.innerHTML = fmtPri(PRIX_MENSUEL) + ' <span class="pm-pper">HTG/mois</span>';
  if(planAnn)  planAnn.innerHTML  = fmtPri(PRIX_ANNUEL)  + ' <span class="pm-pper">HTG/an</span>';
  // Bouton Activer Premium
  var pmBtn = document.getElementById('pm-btn');
  if(pmBtn){
    var curPlan = S.selPlanId || 'mensuel';
    var curPrix = curPlan === 'annuel' ? PRIX_ANNUEL : PRIX_MENSUEL;
    var curUnite = curPlan === 'annuel' ? 'HTG/an' : 'HTG/mois';
    pmBtn.textContent = 'Activer Premium — ' + fmtPri(curPrix) + ' ' + curUnite + ' →';
  }
  // selPlan onclick update
  var planCards = document.querySelectorAll('.pm-plan');
  planCards.forEach(function(card){
    var isMens = card.getAttribute('onclick') && card.getAttribute('onclick').includes('mensuel');
    var prix   = isMens ? PRIX_MENSUEL : PRIX_ANNUEL;
    var unite  = isMens ? 'HTG/mois' : 'HTG/an';
    var txt    = fmtPri(prix) + ' ' + unite;
    // Update onclick pou pase bon prix
    card.setAttribute('onclick', "selPlan(this,'" + (isMens?'mensuel':'annuel') + "','" + txt + "')");
  });
  // Expired wall / renewal wall si egziste
  var expBtn = document.querySelector('#expired-wall button');
  if(expBtn && expBtn.textContent.includes('HTG')){
    expBtn.textContent = '⭐ Passer Premium — ' + fmtPri(PRIX_MENSUEL) + ' HTG/mois';
  }
}

// ── CLOCK ──
function tick(){var n=new Date();var el=document.getElementById('clock');if(el)el.textContent=String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0');}
// tick démarre apre DOM chaje (evite 'document is not defined')

// ── ONBOARDING ──
var obSec='';
function obNext(step){
  if(step===0){
    var biz=document.getElementById('ob-biz').value.trim();
    if(!biz){notif('Veuillez indiquer le nom de votre boutique.','err');return;}
    S.settings.bizname=biz;
    S.settings.currency=document.getElementById('ob-cur').value;
  }
  if(step===1){
    if(!obSec){notif('Choisissez votre secteur.','err');return;}
    S.settings.sector=obSec;
    var icons={marche:'🛒',pharmacie:'💊',electronique:'📱',restaurant:'🍽️',store:'👗',quincaillerie:'🔧',depot:'🏭',salon:'✂️',service:'🛠️'};
    document.getElementById('ob-confirm').textContent='Votre espace '+S.settings.bizname+' est configuré en mode '+SECTOR_LABELS[obSec]+'.';
    document.getElementById('ob-summary').innerHTML=[
      obRow('🏪',S.settings.bizname),obRow(icons[obSec],SECTOR_LABELS[obSec]),
      obRow('💰',S.settings.currency)
    ].join('');
  }
  goObStep(step+1);
}
function obRow(ico,val){return '<div style="display:flex;align-items:center;gap:7px;color:rgba(255,255,255,.85);font-size:13px;font-weight:600"><span>'+ico+'</span><span>'+val+'</span></div>';}
function obBack(s){goObStep(s-1);}
function goObStep(n){
  ['os0','os1','os2'].forEach(function(id,i){document.getElementById(id).classList.toggle('on',i===n);});
  ['d0','d1','d2'].forEach(function(id,i){document.getElementById(id).classList.toggle('on',i===n);});
  var label=document.getElementById('ob-step-label');
  if(label) label.textContent=(n+1)+' / 3';
  var trialEl=document.getElementById('ob-trial-days');
  if(trialEl) trialEl.textContent=TRIAL_DAYS;
}
function selSec(el,sec){
  document.querySelectorAll('.sec-card').forEach(function(c){c.classList.remove('sel');});
  el.classList.add('sel'); obSec=sec;
  document.getElementById('ob-btn1').disabled=false;
}
function launchApp(){
  if(!AUTH_ACCESS_TOKEN||!AUTH_USER_ID){
    window.location.replace('index.html');
    return;
  }
  var sector=S.settings.sector||'marche';
  var seeds=(SECTOR_SEEDS[sector]||SECTOR_SEEDS.marche).map(function(p){
    return Object.assign({id:uid(),icon:'',img:'',barcode:'',source:'manual',connType:''},p);
  });
  var button=document.getElementById('ob-launch-btn');
  if(button){button.disabled=true;button.textContent='⏳ Création de votre boutique...';}
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/rpc/create_business',{
    method:'POST',
    body:JSON.stringify({
      p_bizname:S.settings.bizname,
      p_secteur:S.settings.sector||'marche',
      p_currency:S.settings.currency||'HTG'
    })
  }).then(function(response){
    return response.text().then(function(body){
      if(!response.ok) throw new Error(body||'Création de la boutique impossible.');
      return body?JSON.parse(body):'';
    });
  }).then(function(businessId){
    if(typeof businessId!=='string'||!businessId) throw new Error('Identifiant de boutique invalide.');
    localStorage.setItem('konektem_current_biz',businessId);
    return bootstrapMembership().then(function(member){
      if(!member||member.business_id!==businessId)
        throw new Error('Impossible de charger le rôle de propriétaire après la création.');
      S.settings.onboardingDone=true;
      S.settings.trialStart=S.settings.trialStart||new Date().toISOString();
      S.settings.sector=sector;
      S.categories=SECTOR_CATS[sector]||['Général'];
      S.products=seeds;
      return member;
    });
  }).then(function(){
    save();
    startApp();
  }).catch(function(error){
    if(button){button.disabled=false;button.textContent='🚀 Lancer Konektem';}
    notif('❌ '+error.message,'err');
  });
}

// ── APP START ──
// ════════════════════════════════════════
// SYNC SUPABASE — tire + pouse done
// Chèche plan, statut, ban depi admin
// ════════════════════════════════════════
var SUPA_URL_APP = 'https://mnpgapvltdrpztnjmeie.supabase.co';
var SUPA_KEY_APP = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ucGdhcHZsdGRycHp0bmptZWllIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQxMzg5NDQsImV4cCI6MjA4OTcxNDk0NH0.6R9xGtGSJivvVxwqI2EfWjK3pAArZquIMxeEi-lt6tE';

function syncUserToSupabase(){
  var email = getCurrentUserEmail();
  if(!email) return;
  S.userEmail = email;

  // Read platform account status and subscription fields; never upsert this row from the browser.
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_users?email=eq.'+encodeURIComponent(email)+'&select=plan,status,trial_days,premium_date,premium_plan,message_global,price_mensuel,price_annuel')
    .then(function(r){if(!r.ok)throw new Error('Chargement du compte impossible ('+r.status+').');return r.json();})
    .then(function(data){
      if(!Array.isArray(data) || data.length === 0) return;
      var remote = data[0];

      // ── VERIFYE BAN oswa LOCK ──
      if(remote.status === 'banned'){
        showBannedWall();
        return;
      }
      if(remote.status === 'locked'){
        showLockedWall();
        return;
      }

      // ── SYNC PRI PLAN depi admin ──
      if(remote.price_mensuel && remote.price_mensuel !== PRIX_MENSUEL){
        PRIX_MENSUEL = remote.price_mensuel;
        updatePriceDisplay();
      }
      if(remote.price_annuel && remote.price_annuel !== PRIX_ANNUEL){
        PRIX_ANNUEL = remote.price_annuel;
        updatePriceDisplay();
      }

      // ── VERIFYE EXPIRAYSYON PREMIUM ──
      if(remote.plan === 'premium' && remote.premium_date){
        var premPlan = remote.premium_plan || 'mensuel';
        var premDate = new Date(remote.premium_date);
        var nbJou    = premPlan === 'annuel' ? 365 : 30;
        var expDate  = new Date(premDate.getTime() + nbJou * 86400000);
        if(expDate < new Date()){
          // Premium ekspire — retounen trial
          remote.plan = 'expired_premium';
          // Notif + mur renouvèlman
          if(S.settings.plan === 'premium'){
            S.settings.plan = 'trial';
            S.settings.trialStart = new Date().toISOString();
            save();
            showRenewalWall(premPlan);
          }
        }
      }

      // ── SYNC PLAN depi admin ──
      if(remote.plan === 'premium' && S.settings.plan !== 'premium'){
        // Admin te aktive Premium — mete a jou lokal
        S.settings.plan = 'premium';
        S.settings.premiumDate = remote.premium_date || new Date().toISOString();
        S.settings.premiumPlan = remote.premium_plan || 'mensuel';
        save();
        // Retire mur ekspire
        var wall = document.getElementById('expired-wall');
        if(wall) wall.remove();
        document.getElementById('trial-bar').classList.add('hidden');
        notif('⭐ Premium aktivé pa admin — Mèsi!', 'ok');
        updateTrialBar();
      }

      // Trial la rete fiks sou 7 jou pou tout nouvo kont.

      // ── MESAJ GLOBAL depi admin ──
      if(remote.message_global && remote.message_global !== S.settings.lastGlobalMsg){
        S.settings.lastGlobalMsg = remote.message_global;
        save();
        notif('📢 ' + remote.message_global, 'inf');
      }

    })
    .catch(function(error){
      console.warn('[Konektem] Account sync failed:',error.message);
    });
}

// ── Sync done biznis (atik, vant, kliyan) pou propriétaire ──
// Stocke kòm JSONB nan konektem_data table
function pushBizDataToSupabase(email){
  if(!email||!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.role!=='owner') return;
  var bizData = {
    email:     email,
    biz_id:    S.settings.businessId || email,
    products:  JSON.stringify(S.products || []),
    sales:     JSON.stringify((S.sales || []).slice(0, 500)), // dènye 500
    clients:   JSON.stringify(S.clients || []),
    categories: JSON.stringify(S.categories || []),
    fournisseurs: JSON.stringify(S.fournisseurs || []),
    achats:     JSON.stringify(S.achats || []),
    depenses:   JSON.stringify(S.depenses || []),
    payroll:    JSON.stringify(S.payroll || []),
    retraits:   JSON.stringify(S.retraits || []),
    attendance: JSON.stringify(S.attendance || []),
    settings: JSON.stringify({
      bizname: S.settings.bizname || '',
      cashier: S.settings.cashier || '',
      sector: S.settings.sector || '',
      currency: S.settings.currency || 'HTG',
      plan: S.settings.plan || 'trial',
      language: S.settings.language || 'fr',
      minNetMargin: Number(S.settings.minNetMargin || 20),
      maxOwnerWithdrawalPct: Number(S.settings.maxOwnerWithdrawalPct || 30)
    }),
    updated_at: new Date().toISOString()
  };
  appSupabaseFetch(SUPA_URL_APP + '/rest/v1/konektem_data', {
    method: 'POST',
    headers: {
      'Prefer': 'resolution=merge-duplicates,return=minimal',
      'on_conflict': 'email'
    },
    body: JSON.stringify(bizData)
  })
  .then(function(response){
    if(!response.ok) throw new Error('Sync des données boutique refusée ('+response.status+').');
    console.log('[Konektem] BizData sync →', response.status);
  })
  .catch(function(err){
    console.warn('[Konektem] BizData sync echwe:', err.message);
  });
}

// ── Tire done biznis depi Supabase ──
// Rele sa lè propriétaire konekte sou nouvo aparèy
function pullBizDataFromSupabase(email, onDone){
  if(!email||!CURRENT_MEMBERSHIP||!['owner','manager'].includes(CURRENT_MEMBERSHIP.role)) return;
  appSupabaseFetch(SUPA_URL_APP + '/rest/v1/konektem_data?biz_id=eq.' + encodeURIComponent(CURRENT_BIZ_ID) + '&select=*')
  .then(function(r){if(!r.ok)throw new Error('Lecture des données boutique refusée ('+r.status+').');return r.json();})
  .then(function(data){
    if(!data || !data.length) { if(onDone) onDone(false); return; }
    var biz = data[0];
    // Sèlman mete a jou si done Supabase yo pi resan ke lokal yo
    var remoteDate = biz.updated_at ? new Date(biz.updated_at) : null;
    var localDate  = S.settings.lastBizSync ? new Date(S.settings.lastBizSync) : null;
    if(remoteDate && (!localDate || remoteDate > localDate)){
      try {
        var prods = JSON.parse(biz.products || '[]');
        var sales = JSON.parse(biz.sales || '[]');
        var clients = JSON.parse(biz.clients || '[]');
        var cats  = JSON.parse(biz.categories || '[]');
        var fourns = JSON.parse(biz.fournisseurs || '[]');
        var achats = JSON.parse(biz.achats || '[]');
        var depenses = JSON.parse(biz.depenses || '[]');
        var payroll = JSON.parse(biz.payroll || '[]');
        var retraits = JSON.parse(biz.retraits || '[]');
        var attendance = JSON.parse(biz.attendance || '[]');
        var settings = biz.settings ? JSON.parse(biz.settings) : {};
        if(prods.length)   S.products   = prods;
        if(sales.length)   S.sales      = sales;
        if(clients.length) S.clients    = clients;
        if(cats.length)    S.categories = cats;
        if(fourns.length)  S.fournisseurs = fourns;
        if(achats.length)  S.achats = achats;
        if(depenses.length) S.depenses = depenses;
        if(payroll.length)  S.payroll = payroll;
        if(retraits.length) S.retraits = retraits;
        if(attendance.length) S.attendance = attendance;
        if(settings.bizname) S.settings.bizname = settings.bizname;
        if(settings.cashier) S.settings.cashier = settings.cashier;
        if(settings.sector) S.settings.sector = settings.sector;
        if(settings.currency) S.settings.currency = settings.currency;
        if(settings.plan) S.settings.plan = settings.plan;
        if(settings.language) S.settings.language = settings.language;
        if(settings.minNetMargin) S.settings.minNetMargin = Number(settings.minNetMargin);
        if(settings.maxOwnerWithdrawalPct) S.settings.maxOwnerWithdrawalPct = Number(settings.maxOwnerWithdrawalPct);
        S.settings.lastBizSync = biz.updated_at;
        save();
        console.log('[Konektem] BizData pulled:', prods.length, 'prods,', sales.length, 'sales');
        if(onDone) onDone(true);
      } catch(e) {
        console.error('[Konektem] BizData parse error:', e);
        if(onDone) onDone(false);
      }
    } else {
      if(onDone) onDone(false);
    }
  })
  .catch(function(){ if(onDone) onDone(false); });
}

// ══════════════════════════════════════════════════════════════
// SYNC VANT + STOCK AN TAN REYÈL (Multi-appareil)
// ══════════════════════════════════════════════════════════════

function getSyncId(){
  // Itilize business_id kòm idantifyan boutik pou sync
  return S.settings.businessId || S.settings.bizname || 'default';
}

function getSyncEmail(){
  return getSessionUserEmail();
}

// Sove yon vant nan Supabase pou sync
function syncSaleToCloud(sale){
  var bizId = getSyncId();
  if(!AUTH_USER_ID||!bizId||!CURRENT_MEMBERSHIP||!sale.syncPending) return Promise.resolve(false);
  var payload={
    id:sale.id,
    business_id:bizId,
    user_email:AUTH_USER_EMAIL,
    cashier_user_id:AUTH_USER_ID,
    cashier_name:CURRENT_MEMBERSHIP.name,
    cashier:CURRENT_MEMBERSHIP.name,
    cashier_role:CURRENT_MEMBERSHIP.role,
    num:sale.num,
    date:sale.date,
    items:sale.items,
    subtotal:sale.subtotal||0,
    discount:sale.discount||0,
    tax:sale.tax||0,
    total:sale.total,
    method:sale.method,
    payment_method:sale.payment_method||null,
    payment_reference:sale.payment_reference||null,
    confirmed_by:sale.confirmed_by||null,
    confirmed_at:sale.confirmed_at||null,
    client_nom:sale.clientNom||null,
    client_tel:sale.clientTel||null,
    rendu:sale.rendu||0,
    is_retour:sale.isRetour||false,
    rembourse:sale.rembourse||false
  };
  return appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_sales', {
    method:'POST',
    headers:{'Prefer':'return=minimal'},
    body:JSON.stringify(payload)
  })
  .then(function(response){
    if(response.status===409){
      return appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_sales?id=eq.'
        +encodeURIComponent(sale.id)+'&select=id,cashier_user_id')
        .then(function(check){return check.ok?check.json():[];})
        .then(function(rows){
          if(!rows.some(function(row){return row.cashier_user_id===AUTH_USER_ID;}))
            throw new Error('Une vente portant le même identifiant existe déjà.');
          sale.syncPending=false;save();
          sendOwnerPush('sale','sale:'+sale.id,{saleNo:sale.num,amount:sale.total});
          return true;
        });
    }
    if(!response.ok) throw new Error('Enregistrement de la vente refusé ('+response.status+').');
    sale.syncPending=false;
    save();
    console.log('[Sync] Vente enregistrée:',sale.num);
    sendOwnerPush('sale','sale:'+sale.id,{saleNo:sale.num,amount:sale.total});
    return true;
  })
  .catch(function(error){
    console.warn('[Sync] Vente conservée en attente de synchronisation:',error.message);
    return false;
  });
}
function flushPendingSales(){
  (S.sales||[]).filter(function(sale){return sale.syncPending;}).forEach(syncSaleToCloud);
}

// Sync tout stock atik yo
function syncProductsToCloud(){
  var email = getSyncEmail();
  var bizId = getSyncId();
  if(!email || !bizId || !S.products.length || !CURRENT_MEMBERSHIP
     || !['owner','manager'].includes(CURRENT_MEMBERSHIP.role)) return;
  var products = S.products.map(function(p){
    return {
      id:          p.id,
      business_id: bizId,
      user_email:  email,
      name:        p.name,
      price:       p.price,
      cost:        p.cost||0,
      stock:       p.stock,
      low_stock:   p.lowStock||5,
      category:    p.category||'',
      barcode:     p.barcode||'',
      img:         p.img||'',
      source:      p.source||'manual',
      updated_at:  new Date().toISOString()
    };
  });
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_products', {
    method:'POST',
    headers:{
      'Prefer':'resolution=merge-duplicates,return=minimal',
      'on_conflict':'id'
    },
    body: JSON.stringify(products)
  })
  .then(function(response){
    if(!response.ok) throw new Error('Synchronisation du stock refusée ('+response.status+').');
    console.log('[Sync] Stock cloud:',products.length,'articles');
  })
  .catch(function(err){ console.warn('[Sync] Stock echwe:', err.message); });
}

// Tire vant + stock depi cloud (pou patron wè done kasye)
function pullFromCloud(){
  var email = getSyncEmail();
  var bizId = getSyncId();
  if(!email || !bizId) return;
  // Tire vant 30 dènye jou
  var since = new Date(Date.now()-30*86400000).toISOString();
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_sales?business_id=eq.'+encodeURIComponent(bizId)+'&date=gte.'+since+'&order=date.desc&limit=500')
  .then(function(r){if(!r.ok)throw new Error('Lecture des ventes refusée ('+r.status+').');return r.json();})
  .then(function(cloudSales){
    if(!Array.isArray(cloudSales)) return;
    var localById=new Map(S.sales.map(function(sale){return [sale.id,sale];}));
    var newCount=0;
    cloudSales.forEach(function(cs){
      var existing=localById.get(cs.id);
      if(existing&&existing.syncPending) return;
      if(!existing) newCount++;
      var converted={
        id:cs.id, num:cs.num, date:cs.date,
        items:cs.items||[], subtotal:cs.subtotal||0,
        discount:cs.discount||0, tax:cs.tax||0,
        total:cs.total, method:cs.method,
        payment_method:cs.payment_method||null,
        payment_reference:cs.payment_reference||null,
        confirmed_by:cs.confirmed_by||null,
        confirmed_at:cs.confirmed_at||null,
        cashier:cs.cashier, cashierRole:cs.cashier_role,
        cashierUserId:cs.cashier_user_id,cashierName:cs.cashier_name,
        clientNom:cs.client_nom, clientTel:cs.client_tel,
        rendu:cs.rendu||0, isRetour:cs.is_retour||false,
        rembourse:cs.rembourse||false, locked:true,syncPending:false
      };
      if(existing) Object.assign(existing,converted);
      else S.sales.push(converted);
    });
    S.sales.sort(function(a,b){ return new Date(b.date)-new Date(a.date); });
    save();
    if(document.getElementById('view-recu').classList.contains('on')) renderRecu();
    if(document.getElementById('view-backoffice').classList.contains('on')) renderBO();
    if(newCount) notif('📥 '+newCount+' vente(s) synchronisée(s)','inf');
  })
  .catch(function(err){ console.warn('[Sync] Pull echwe:', err.message); });

  // Tire stock atik tou
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_products?business_id=eq.'+encodeURIComponent(bizId))
  .then(function(r){if(!r.ok)throw new Error('Lecture du stock refusée ('+r.status+').');return r.json();})
  .then(function(cloudProds){
    if(!Array.isArray(cloudProds)||!cloudProds.length) return;
    // Mete a jou stock lokal sèlman (pa ekrase done lokal konplè)
    cloudProds.forEach(function(cp){
      var local = S.products.find(function(p){ return p.id===cp.id; });
      if(local && cp.updated_at > (local.updatedAt||'')){ local.stock = cp.stock; }
    });
    save();
    if(document.getElementById('view-pos').style.display!=='none') renderProds();
    console.log('[Sync] Stock mete a jou depi cloud');
  })
  .catch(function(error){console.warn('[Sync] Stock pull failed:',error.message);});
  pullCustomersFromCloud();
  flushPendingSales();
  flushPendingCustomers();
}

function customerPayload(client){
  return {
    business_id:CURRENT_BIZ_ID,
    name:client.name,
    phone:client.tel||'',
    address:client.addr||null,
    notes:client.note||null,
    created_by:AUTH_USER_ID,
    updated_by:AUTH_USER_ID
  };
}
function syncCustomerToCloud(client){
  if(!CURRENT_MEMBERSHIP||!['owner','manager'].includes(CURRENT_MEMBERSHIP.role))
    return Promise.reject(new Error('Accès refusé.'));
  var url=SUPA_URL_APP+'/rest/v1/customers';
  var options={method:'POST',headers:{'Prefer':'return=representation'},body:JSON.stringify(customerPayload(client))};
  if(client.cloudId){
    url+='?id=eq.'+encodeURIComponent(client.cloudId)+'&business_id=eq.'+encodeURIComponent(CURRENT_BIZ_ID);
    options.method='PATCH';
    options.headers.Prefer='return=representation';
  }
  return appSupabaseFetch(url,options).then(function(response){
    if(!response.ok)throw new Error('Synchronisation du client refusée ('+response.status+').');
    return response.json();
  }).then(function(rows){
    if(!client.cloudId&&(!Array.isArray(rows)||!rows[0]||rows[0].id==null))
      throw new Error('Le serveur n’a pas retourné l’identifiant du client.');
    if(!client.cloudId)client.cloudId=String(rows[0].id);
    client.syncPending=false;
    save();
    return client;
  });
}
function flushPendingCustomers(){
  (S.clients||[]).filter(function(client){return client.syncPending;}).forEach(function(client){
    syncCustomerToCloud(client).catch(function(error){console.warn('[Sync] Client en attente:',error.message);});
  });
}
function pullCustomersFromCloud(){
  if(!can('clients')||!CURRENT_BIZ_ID)return;
  var url=SUPA_URL_APP+'/rest/v1/customers?select=id,name,phone,address,notes,business_id'
    +'&business_id=eq.'+encodeURIComponent(CURRENT_BIZ_ID)+'&order=id.asc';
  appSupabaseFetch(url).then(function(response){
    if(!response.ok)throw new Error('Lecture des clients refusée ('+response.status+').');
    return response.json();
  }).then(function(rows){
    if(!Array.isArray(rows))return;
    rows.forEach(function(row){
      var existing=(S.clients||[]).find(function(client){
        return client.cloudId===String(row.id)||client.id==='cloud-'+row.id;
      });
      if(existing&&existing.syncPending)return;
      var client={id:existing?existing.id:'cloud-'+row.id,cloudId:String(row.id),
        name:row.name,tel:row.phone||'',addr:row.address||'',note:row.notes||'',syncPending:false};
      if(existing)Object.assign(existing,client);
      else S.clients.push(client);
    });
    save();
    if(document.getElementById('view-clients')&&document.getElementById('view-clients').classList.contains('on'))renderClients();
  }).catch(function(error){console.warn('[Sync] Clients indisponibles:',error.message);});
}
window.addEventListener('online',function(){flushPendingSales();flushPendingCustomers();});

function showRenewalWall(plan){
  if(document.getElementById('renewal-wall')) return;
  var wall = document.createElement('div');
  wall.id = 'renewal-wall';
  wall.style.cssText = 'position:fixed;inset:0;z-index:2000;background:linear-gradient(135deg,#0D1F2D,#0a1f14);display:flex;align-items:center;justify-content:center;padding:20px;';
  var inner = document.createElement('div');
  inner.style.cssText = 'background:rgba(255,255,255,.05);border:1px solid rgba(245,158,11,.3);border-radius:20px;padding:32px;width:100%;max-width:380px;text-align:center;';
  // Bloke klike deyò
  wall.addEventListener('click', function(e){ e.stopPropagation(); });
  document.body.style.overflow = 'hidden';

  var h = document.createElement('div');
  h.innerHTML = '<div style="font-size:46px;margin-bottom:14px;">⏰</div>'
    + '<div style="font-size:20px;font-weight:800;color:#fff;margin-bottom:8px;">Plan '+(plan==='annuel'?'Annuel':'Mensuel')+' ekspire</div>'
    + '<div style="font-size:13px;color:rgba(255,255,255,.5);margin-bottom:16px;line-height:1.6;">Plan Premium ou ekspire. Renouvle pou kontinye san limit.</div>';

  var btn = document.createElement('button');
  btn.style.cssText = 'width:100%;padding:14px;border:none;border-radius:10px;background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff;font-weight:800;font-size:15px;cursor:pointer;';
  btn.textContent = '🔄 Renouvle Premium ak 4Poch';
  btn.onclick = function(e){
    e.stopPropagation();
    wall.style.display = 'none';
    document.body.style.overflow = '';
    S.selPlanId = plan;
    do4Poch(btn);
  };

  var note = document.createElement('div');
  note.style.cssText = 'font-size:11px;color:rgba(255,255,255,.25);margin-top:10px;';
  note.textContent = '🔒 Peman sekirize atravè 4Poch Gateway';

  inner.appendChild(h);
  inner.appendChild(btn);
  inner.appendChild(note);
  wall.appendChild(inner);
  document.body.appendChild(wall);

  // Push notifikasyon si pèmisyon disponib
  if('Notification' in window && Notification.permission === 'granted'){
    new Notification('Konektem — Abonnement expiré', {
      body: 'Votre plan ' + (plan==='annuel'?'Annuel':'Mensuel') + ' est expiré. Renouvelez pour continuer.',
      icon: '/manifest.json'
    });
  }
}

function showLockedWall(){
  if(document.getElementById('locked-wall')) return;
  var wall = document.createElement('div');
  wall.id   = 'locked-wall';
  wall.style.cssText = 'position:fixed;inset:0;z-index:3000;background:#0D1F2D;display:flex;align-items:center;justify-content:center;padding:20px;';
  wall.addEventListener('click', function(e){ e.stopPropagation(); });
  document.body.style.overflow = 'hidden';

  var inner = document.createElement('div');
  inner.style.cssText = 'text-align:center;max-width:360px;';

  var ico = document.createElement('div');
  ico.style.cssText = 'font-size:56px;margin-bottom:16px;';
  ico.textContent = '🔒';

  var title = document.createElement('div');
  title.style.cssText = 'font-size:22px;font-weight:800;color:#fff;margin-bottom:10px;';
  title.textContent = 'Abònman an ekspire';

  var sub = document.createElement('div');
  sub.style.cssText = 'font-size:13px;color:rgba(255,255,255,.65);line-height:1.7;margin-bottom:18px;';
  sub.textContent = 'Chwazi yon plan epi peye an sekirite ak 4Poch pou reaktive aksè Konektem.';

  var planGroup = document.createElement('div');
  planGroup.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;';
  var selectedPlan = S.selPlanId || 'mensuel';
  var planButtons = {};
  [
    {id:'mensuel',label:'Mensuel',price:'20 USD/mois'},
    {id:'annuel',label:'Anyèl',price:'100 USD/an'}
  ].forEach(function(plan){
    var planButton = document.createElement('button');
    planButton.type = 'button';
    planButton.setAttribute('aria-pressed',String(selectedPlan===plan.id));
    planButton.style.cssText = 'padding:11px 8px;border:1px solid '+(selectedPlan===plan.id?'#22c55e':'rgba(255,255,255,.2)')+';border-radius:9px;background:'+(selectedPlan===plan.id?'rgba(34,197,94,.16)':'rgba(255,255,255,.05)')+';color:#fff;font-weight:700;cursor:pointer;';
    planButton.textContent = plan.label+' · '+plan.price;
    planButton.onclick = function(){
      selectedPlan = plan.id;
      S.selPlanId = plan.id;
      Object.keys(planButtons).forEach(function(id){
        var active = id===selectedPlan;
        planButtons[id].setAttribute('aria-pressed',String(active));
        planButtons[id].style.borderColor = active?'#22c55e':'rgba(255,255,255,.2)';
        planButtons[id].style.background = active?'rgba(34,197,94,.16)':'rgba(255,255,255,.05)';
      });
    };
    planButtons[plan.id] = planButton;
    planGroup.appendChild(planButton);
  });

  var payButton = document.createElement('button');
  payButton.id = 'locked-pay-btn';
  payButton.type = 'button';
  payButton.style.cssText = 'width:100%;padding:14px 18px;border:0;border-radius:10px;background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff;font-weight:800;font-size:15px;cursor:pointer;';
  payButton.textContent = '💳 Peye ak 4Poch';
  payButton.onclick = function(){
    S.selPlanId = selectedPlan;
    do4Poch(payButton);
  };

  var paymentStatus = document.createElement('div');
  paymentStatus.id = 'locked-payment-status';
  paymentStatus.setAttribute('role','status');
  paymentStatus.setAttribute('aria-live','polite');
  paymentStatus.style.cssText = 'min-height:18px;margin-top:8px;color:#fecaca;font-size:12px;line-height:1.5;';

  var ownerHint = document.createElement('div');
  ownerHint.style.cssText = 'font-size:11px;color:rgba(255,255,255,.45);line-height:1.5;margin-top:4px;';
  ownerHint.textContent = 'Se pwopriyetè boutik la sèlman ki ka renouvle abònman an.';

  inner.appendChild(ico);
  inner.appendChild(title);
  inner.appendChild(sub);
  inner.appendChild(planGroup);
  inner.appendChild(payButton);
  inner.appendChild(paymentStatus);
  inner.appendChild(ownerHint);
  wall.appendChild(inner);
  document.body.appendChild(wall);
}



function showBannedWall(){
  if(document.getElementById('banned-wall')) return;
  var wall = document.createElement('div');
  wall.id = 'banned-wall';
  wall.style.cssText = 'position:fixed;inset:0;z-index:3000;background:#0D1F2D;display:flex;align-items:center;justify-content:center;padding:20px;';
  var inner = document.createElement('div');
  inner.style.cssText = 'text-align:center;max-width:360px;';
  inner.innerHTML = '<div style="font-size:48px;margin-bottom:16px;">🚫</div>'
    + '<div style="font-size:20px;font-weight:800;color:#fff;margin-bottom:8px;">Kont bloke</div>'
    + '<div style="font-size:13px;color:rgba(255,255,255,.5);line-height:1.6;margin-bottom:20px;">Kont ou te bloke pa administratè Konektem. Kontakte sipò pou plis enfòmasyon.</div>'
    + '<a href="https://wa.me/'+WHATSAPP_NUM+'" target="_blank" style="display:inline-block;padding:11px 24px;background:#25D366;border-radius:8px;color:#fff;font-weight:800;font-size:14px;text-decoration:none;">💬 Kontakte Sipò</a>';
  wall.appendChild(inner);
  document.body.appendChild(wall);
}

function handlePendingPremiumCheckout(){
  var plan='';
  try{
    plan=localStorage.getItem('konektem_pending_checkout')||'';
    if(plan) localStorage.removeItem('konektem_pending_checkout');
  }catch(error){return;}
  if(!['mensuel','annuel'].includes(plan)) return;
  if(!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.role!=='owner'){
    notif('Se pwopriyetè biznis la sèlman ki ka achte Premium.','err');
    return;
  }
  S.selPlanId=plan;
  var plans=document.querySelectorAll('.pm-plan');
  if(plans.length>1){
    plans[0].classList.toggle('sel',plan==='mensuel');
    plans[1].classList.toggle('sel',plan==='annuel');
  }
  var button=document.getElementById('4poch-btn');
  if(button) button.textContent='Peye '+(plan==='annuel'?'100 USD/an':'20 USD/mwa')+' ak 4Poch';
  showPremium();
  notif('Boutik ou pare. Konfime plan ou pou kontinye ak peman 4Poch.','inf');
}

function startApp(){
  if(!requireAuthSession()) return;
  document.getElementById('screen-ob').classList.add('hidden');
  var app=document.getElementById('screen-app');
  app.style.display='flex'; app.style.flexDirection='column'; app.style.height='100%';
  applyLanguage();
  // Démare clock sèlman apre DOM prèt
  tick(); setInterval(tick, 1000);
  updateTopbar(); updateTrialBar();
  checkTrialOnStart();
  refreshMerchantPaymentMethods(false).catch(function(){});
  initDarkMode();
  // Pull done biznis si Premium (nouvo aparèy oswa apre lon tan)
  setTimeout(function(){
    var ueml = getCurrentUserEmail();
    if(ueml && S.settings.plan === 'premium'){
      pullBizDataFromSupabase(ueml, function(pulled){
        if(pulled){
          renderProds(); renderInv(); renderRecu(); renderCatBar();
          notif('🔄 Données synchronisées depuis le cloud','ok');
        }
      });
    }
  }, 3000);

  setTimeout(syncUserToSupabase, 2000);
  setTimeout(syncProductsToCloud, 3000);
  setTimeout(pullFromCloud, 4000);
  // Poll Supabase chak 60 segonn
  setInterval(function(){
    if(document.visibilityState === 'visible'){
      syncUserToSupabase();
      pullFromCloud();
    }
  }, 60000);
  // Pull chak 30 segonn pou wè done kasye rapid
  setInterval(function(){
    if(document.visibilityState === 'visible') pullFromCloud();
  }, 30000);
  // Presence tracking — voye chak 60 segonn
  sendPresence();
  checkSupportReplies();
  setInterval(function(){
    if(document.visibilityState === 'visible') sendPresence();
  }, 60000);
  setInterval(function(){
    if(document.visibilityState === 'visible') checkSupportReplies();
  }, 30000);
  // Sync tou lè itilizatè retounen sou app la
  document.addEventListener('visibilitychange', function(){
    if(document.visibilityState === 'visible'){
      syncUserToSupabase();
    }
  });
  updatePriceDisplay();
  setTimeout(checkLowStockNotif, 3000);
  setTimeout(fetchExchangeRate, 1000);
  renderCatBar(); renderProds(); showView('vente');
  applyRoleRestrictions(roleToUiRole(CURRENT_MEMBERSHIP.role));
  var s=S.settings.sector;
  if(s==='restaurant') document.getElementById('f-resto').style.display='block';
  if(s==='pharmacie'){ document.getElementById('f-pharma').style.display='block'; document.getElementById('pharma-tab').style.display='block'; }
  handlePendingPremiumCheckout();
}
function updateTopbar(){
  var s=S.settings;
  document.getElementById('sector-pill').textContent=SECTOR_LABELS[s.sector]||'';
  document.getElementById('cashier-pill').textContent='👤 '+(s.cashier||'Caissier');
  document.getElementById('sb-biz').textContent=s.bizname||'';
  document.getElementById('sb-cash').textContent='👤 '+(s.cashier||'Caissier');
  document.getElementById('sb-sector').textContent=SECTOR_LABELS[s.sector]||'';
}


// ── Tcheke repons admin sou ticket support yo ──
function checkSupportReplies(){
  var email = getOwnerEmail();
  if(!email) return;
  var key = 'konektem_last_support_reply_' + email;
  var lastSeen = localStorage.getItem(key) || '';
  appSupabaseFetch(SUPA_URL_APP + '/rest/v1/konektem_support?email=eq.' + encodeURIComponent(email) + '&admin_reply=not.is.null&order=replied_at.desc&limit=10')
  .then(function(response){ if(!response.ok) throw new Error('Support reply '+response.status); return response.json(); })
  .then(function(tickets){
    if(!Array.isArray(tickets) || !tickets.length) return;
    var latest = tickets[0];
    var marker = String(latest.id || '') + ':' + String(latest.replied_at || '');
    if(marker === lastSeen) return;
    localStorage.setItem(key, marker);
    var message = latest.admin_reply || 'Ekip Konektem voye yon repons sou ticket ou.';
    notif('📨 Nouvo repons support', 'ok');
    showSupportReplyModal(latest);
    if('Notification' in window && Notification.permission === 'granted'){
      new Notification('Konektem — Repons Support', {body:message});
    }
  })
  .catch(function(error){ console.warn('[Support] Reply check failed:', error.message); });
}

function showSupportReplyModal(ticket){
  var old = document.getElementById('supportReplyMov');
  if(old) old.remove();
  var customerName = ticket.customer_name || ticket.bizname || 'Kliyan Konektem';
  var customerEmail = ticket.email || '';
  var mov = document.createElement('div');
  mov.id = 'supportReplyMov';
  mov.className = 'mov show';
  mov.style.zIndex = '3100';
  var inner = document.createElement('div');
  inner.className = 'modal';
  inner.style.maxWidth = '440px';
  inner.innerHTML = '<div style="text-align:center;margin-bottom:14px;">'
    + '<div style="font-size:38px;">📨</div>'
    + '<h3 style="margin:6px 0 3px;">Repons ekip Konektem</h3>'
    + '<div style="font-size:13px;color:var(--text2);font-weight:700;">Pou: '+escapeSupportText(customerName)+'</div>'
    + (customerEmail ? '<div style="font-size:11px;color:var(--text3);">'+escapeSupportText(customerEmail)+'</div>' : '')
    + '<div style="font-size:11px;color:var(--text3);margin-top:3px;">Ticket #'+String(ticket.id || '')+'</div></div>'
    + '<div style="background:rgba(74,158,255,.1);border:1px solid rgba(74,158,255,.3);border-radius:8px;padding:14px;font-size:14px;line-height:1.55;white-space:pre-wrap;">'
    + escapeSupportText(ticket.admin_reply || '') + '</div>'
    + '<div style="font-size:11px;color:var(--text3);margin-top:10px;">'+new Date(ticket.replied_at || Date.now()).toLocaleString('fr-FR')+'</div>'
    + '<div id="support-reply-footer" class="mfooter"></div>';
  mov.appendChild(inner);
  mov.addEventListener('click', function(e){ if(e.target === mov) mov.remove(); });
  document.body.appendChild(mov);
  var close = document.createElement('button');
  close.className = 'btn-g';
  close.textContent = 'Mwen konprann';
  close.onclick = function(){ mov.remove(); };
  document.getElementById('support-reply-footer').appendChild(close);
}

function escapeSupportText(value){
  return String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
// ── NAVIGATION ──
var boOpen=false;

function closeSb(){
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sbOv').classList.remove('show');
  document.body.style.overflow='';
}
function toggleSb(){
  var isOpen=document.getElementById('sidebar').classList.contains('open');
  if(isOpen){ closeSb(); }
  else {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sbOv').classList.add('show');
    document.body.style.overflow='hidden';
  }
}
function nav(view,el){
  closeSb();
  if(el){document.querySelectorAll('.sb-item').forEach(function(x){x.classList.remove('on');});el.classList.add('on');}
  showView(view);
}
function startAttendanceLog(name, role, action){
  if(!S.attendance) S.attendance=[];
  var now = new Date();
  var existing = (S.attendance || []).find(function(x){ return x.employee === name && !x.end; });
  if(action === 'in' && existing) return existing;
  if(action === 'out' && existing){
    existing.end = now.toISOString();
    existing.durationMin = Math.max(1, Math.round((now - new Date(existing.start)) / 60000));
    existing.status = 'sortie';
    save();
    sendOwnerPush('attendance_out','attendance:'+existing.id+':out',{});
    return existing;
  }
  var entry = {
    id: uid(),
    employee: name,
    role: role || 'caissier',
    action: action,
    start: now.toISOString(),
    end: null,
    durationMin: 0,
    status: action === 'in' ? 'present' : 'sortie'
  };
  S.attendance.unshift(entry);
  if(S.attendance.length > 50) S.attendance = S.attendance.slice(0, 50);
  save();
  if(action === 'in') sendOwnerPush('attendance_in','attendance:'+entry.id+':in',{});
  return entry;
}

function renderDashboard(){
  var grid = document.getElementById('dashboard-grid');
  var feed = document.getElementById('dashboard-feed');
  if(!grid || !feed) return;
  var isOwner = CURRENT_ROLE === 'proprio' || CURRENT_ROLE === 'gerant';
  var dashRole = document.getElementById('dashboard-role-label');
  if(dashRole) dashRole.textContent = isOwner ? 'Vue Propriétaire Boutique' : 'Vue Employé Boutique';

  var salesToday = S.sales.filter(function(s){
    var d = new Date(s.date);
    var today = new Date();
    return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
  });
  var revenuTotal = S.sales.reduce(function(sum, s){ return sum + (Number(s.total) || 0); }, 0);
  var revenuToday = salesToday.reduce(function(sum, s){ return sum + (Number(s.total) || 0); }, 0);
  var stockFaible = (S.products || []).filter(function(p){ return Number(p.stock || 0) <= Number(p.lowStock || 5); }).length;
  var totalClients = (S.clients || []).length;
  var cards = isOwner ? [
    {label:'Revenu total', value:fmt(revenuTotal), sub:'Tous les ventes enregistrées', cls:'green'},
    {label:'Ventes aujourd\'hui', value:fmt(revenuToday), sub:salesToday.length+' transactions', cls:'blue'},
    {label:'Clients', value:String(totalClients), sub:'Base client active', cls:'orange'},
    {label:'Stock faible', value:String(stockFaible), sub:'Articles à réapprovisionner', cls:'red'}
  ] : [
    {label:'Ventes du jour', value:fmt(revenuToday), sub:'Votre performance', cls:'green'},
    {label:'Caisse active', value:(S.settings.cashier||'—'), sub:'Employé connecté', cls:'blue'},
    {label:'Produits', value:String((S.products||[]).length), sub:'Stock disponible', cls:'orange'},
    {label:'Alertes', value:String(stockFaible), sub:'Stock bas à surveiller', cls:'red'}
  ];

  grid.innerHTML = cards.map(function(card){
    return '<div class="dashboard-card '+card.cls+'"><div class="dash-kpi-label">'+card.label+'</div><div class="dash-kpi-value">'+card.value+'</div><div class="dash-kpi-sub">'+card.sub+'</div></div>';
  }).join('');

  var attendance = (S.attendance || []).slice().sort(function(a,b){ return new Date(b.start) - new Date(a.start); }).slice(0, 8);
  var playerAttendance = isOwner ? attendance : attendance.filter(function(a){ return a.employee === (S.settings.cashier || ''); });
  var recent = (S.sales || []).slice().sort(function(a, b){ return new Date(b.date) - new Date(a.date); }).slice(0, 5);

  var recentHtml = recent.length ? recent.map(function(s){
    var itemNames = (s.items || []).slice(0,2).map(function(i){ return i.name; }).join(', ');
    return '<div style="padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg);"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;"><strong>#'+(s.num||'')+'</strong><span style="color:var(--accent-d);font-weight:800;">'+fmt(s.total||0)+'</span></div><div style="font-size:12px;color:var(--text2);margin-top:4px;">'+(itemNames || 'Vente')+'</div><div style="font-size:11px;color:var(--text3);margin-top:3px;">'+new Date(s.date).toLocaleString('fr-FR')+' · '+(s.cashier||'—')+'</div></div>';
  }).join('') : '<div style="padding:12px;color:var(--text3);text-align:center;">Aucune vente récente.</div>';

  var presenceHtml = (playerAttendance && playerAttendance.length) ? '<div style="margin-top:16px;border:1px solid var(--border);border-radius:10px;overflow:hidden;background:var(--bg);">'
    + '<div style="padding:10px 12px;border-bottom:1px solid var(--border);font-size:12px;font-weight:800;color:var(--text2);">🕒 Présence du jour</div>'
    + '<div style="display:flex;flex-direction:column;">'
    + playerAttendance.map(function(a){
      var start = new Date(a.start).toLocaleString('fr-FR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
      var end = a.end ? new Date(a.end).toLocaleString('fr-FR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : 'Travail en cours';
      var status = a.end ? 'Sorti' : 'Présent';
      var statusColor = a.end ? 'var(--text3)' : 'var(--accent-d)';
      return '<div style="display:grid;grid-template-columns:1.2fr 1.3fr 1.1fr;gap:8px;padding:10px 12px;border-bottom:1px solid var(--border);font-size:11px;">'
        + '<div><strong>'+a.employee+'</strong></div>'
        + '<div style="color:var(--text2);">'+start+'</div>'
        + '<div style="text-align:right;color:'+statusColor+';font-weight:800;">'+status+'<div style="font-size:10px;color:var(--text3);margin-top:2px;">'+end+'</div></div>'
        + '</div>';
    }).join('')
    + '</div></div>' : '<div style="margin-top:16px;padding:12px;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--text3);text-align:center;">Aucune présence enregistrée.</div>';

  feed.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;">'
    + '<div><div style="font-size:12px;font-weight:800;color:var(--text2);margin-bottom:8px;">📈 Ventes récentes</div>' + recentHtml + '</div>'
    + '<div>' + presenceHtml + '</div>'
    + '</div>';
}

function showView(v){
  var viewPermissions={
    dashboard:'backoffice',
    articles:'articles',clients:'clients',integration:'articles',employes:'employes',
    fournisseurs:'fournisseurs',monplan:'settings',backup:'settings',settings:'settings',
    'payment-methods':'settings',fonctionnalites:'settings',backoffice:'backoffice',finance:'finance'
  };
  if(viewPermissions[v]&&!can(viewPermissions[v])){notif('Accès refusé pour votre rôle.','err');return;}
  boOpen=false;
  if(document.getElementById('bo-btn')) document.getElementById('bo-btn').classList.remove('on');
  var views=['dashboard','articles','recu','tickets','clients','integration','employes','fournisseurs','monplan','backup','settings','payment-methods','fonctionnalites','backoffice','finance'];
  views.forEach(function(x){var el=document.getElementById('view-'+x);if(el){el.style.display='none';el.classList.remove('on');}});
  document.getElementById('view-pos').style.display=(v==='vente')?'flex':'none';
  if(v!=='vente'){var el=document.getElementById('view-'+v);if(el){el.style.display='flex';el.classList.add('on');}}
  if(v==='dashboard') renderDashboard();
  if(v==='articles'){renderInv();updInvCatF();}
  if(v==='recu') renderRecu();
  if(v==='tickets') renderTickets();
  if(v==='clients') renderClients();
  if(v==='integration') renderInteg();
  if(v==='employes') renderEmpGrid();
  if(v==='fournisseurs') renderFournisseurs();
  if(v==='monplan') renderMonPlan();
  if(v==='backup') renderBackupInfo();
  if(v==='settings') renderSet();
  if(v==='payment-methods') loadPaymentMethodSettings();
  if(v==='backoffice'){renderBO();boOpen=true;document.getElementById('bo-btn').classList.add('on');}
  if(v==='finance') renderFinance();
}
function toggleBO(){if(boOpen)showView('vente');else showView('backoffice');}

// ── CATEGORIES ──
function renderCatBar(){
  var bar=document.getElementById('catBar');
  bar.innerHTML='<button class="chip '+(S.activeCat===''?'on':'')+'" onclick="setCat(this,\'\')">Tous</button>';
  S.categories.forEach(function(c){bar.innerHTML+='<button class="chip '+(S.activeCat===c?'on':'')+'" onclick="setCat(this,\''+c+'\')">'+c+'</button>';});
}
function setCat(btn,cat){
  S.activeCat=cat;
  document.querySelectorAll('.chip').forEach(function(x){x.classList.remove('on');});
  btn.classList.add('on'); renderProds();
}
function updInvCatF(){
  var sel=document.getElementById('invCatF');if(!sel)return;
  var cur=sel.value; sel.innerHTML='<option value="">Toutes catégories</option>';
  S.categories.forEach(function(c){sel.innerHTML+='<option value="'+c+'">'+c+'</option>';});
  sel.value=cur;
}

// ── PRODUCTS ──
function getEmoji(cat,sec){
  var m={marche:{'Épicerie':'🌾','Boissons':'🥤','Fruits & Légumes':'🥦','Viandes':'🥩','Condiments':'🧂','Hygiène':'🧴'},
    pharmacie:{'Médicaments':'💊','Vitamines':'💉','Pansements':'🩹','Hygiène':'🧴','Bébé':'👶'},
    electronique:{'Smartphones':'📱','Accessoires':'🔌','Ordinateurs':'💻','Audio/Vidéo':'🎧','Services':'⚡','Câbles':'🔌'},
    restaurant:{'Plats principaux':'🍽️','Boissons':'🥤','Desserts':'🍰','Sandwiches':'🥪','Entrées':'🥗'}};
  return (m[sec]||{})[cat]||'📦';
}
function renderProds(){
  var q=(document.getElementById('posQ')?document.getElementById('posQ').value:'').toLowerCase();
  var grid=document.getElementById('prodGrid');
  var list=S.products.filter(function(p){
    var mq=!q||p.name.toLowerCase().indexOf(q)>-1||(p.barcode||'').toLowerCase().indexOf(q)>-1;
    var mc=!S.activeCat||p.category===S.activeCat;
    return mq&&mc;
  });
  if(!list.length){grid.innerHTML='<div style="color:var(--text3);font-size:13px;grid-column:1/-1;padding:20px">Aucun article trouvé.</div>';return;}
  grid.innerHTML=list.map(function(p){
    var out=p.stock===0, low=p.stock>0&&p.stock<=(p.lowStock||5);
    var imgH=p.img?'<img src="'+p.img+'" alt="'+p.name+'">'
      :'<div class="ni">'+getEmoji(p.category,S.settings.sector)+'</div>';
    var badge=out?'<div class="pc-badge out">Épuisé</div>':low?'<div class="pc-badge low">Bas</div>':'';
    var ph=S.settings.sector==='pharmacie'&&p.dci?'<div class="pc-pharma">'+p.dci+(p.dosage?' · '+p.dosage:'')+'</div>':'';
    return '<div class="pcard '+(out?'out':'')+'" onclick="addCart(\''+p.id+'\')">'
      +'<div class="pc-img">'+imgH+badge+'</div>'
      +'<div class="pc-body"><div class="pc-name">'+p.name+'</div>'
      +(p.barcode?'<div class="pc-ref">'+p.barcode+'</div>':'')+ph
      +'<div class="pc-price">'+fmt(p.price)+'</div></div></div>';
  }).join('');
}
function filterProds(){renderProds();}

function syncCustomerDisplayState(){
  try {
    if(typeof window.writeSharedCustomerState === 'function') {
      window.writeSharedCustomerState();
    }
  } catch (error) {}
}

window.addEventListener('storage', function(event){
  if(!event || event.key !== 'konektem_customer_action') return;
  try {
    var payload = JSON.parse(event.newValue || '{}');
    if(payload && payload.productId && typeof addCart === 'function') {
      addCart(payload.productId);
      try {
        var prod = S.products.find(function(p){ return String(p.id) === String(payload.productId); });
        var total = S.cart.reduce(function(a,x){ return a + (x.price * x.qty); }, 0);
        notif((prod?prod.name:payload.productId) + ' ajouté par le client — Total: ' + fmt(total), 'ok');
      } catch (e) {}
    }
  } catch (error) {}
});

// ── CART ──
function addCart(id){
  var p=S.products.find(function(x){return x.id===id;}); if(!p||p.stock===0)return;
  var ex=S.cart.find(function(x){return x.id===id;});
  if(ex){if(ex.qty>=p.stock){notif('Stock insuffisant !','err');return;}ex.qty++;}
  else S.cart.push(Object.assign({},p,{qty:1}));
  renderCart(); renderProds(); syncCustomerDisplayState();
}
function removeCart(id){S.cart=S.cart.filter(function(x){return x.id!==id;});renderCart();renderProds();syncCustomerDisplayState();}
function chgQty(id,d){
  var it=S.cart.find(function(x){return x.id===id;});
  var pr=S.products.find(function(x){return x.id===id;});
  if(!it)return; it.qty+=d;
  if(it.qty<=0) S.cart=S.cart.filter(function(x){return x.id!==id;});
  else if(pr&&it.qty>pr.stock){it.qty--;notif('Stock insuffisant !','err');}
  renderCart(); renderProds(); syncCustomerDisplayState();
}
function renderCart(){
  var oi=document.getElementById('ordItems');
  var tot=S.cart.reduce(function(a,x){return a+x.qty;},0);
  document.getElementById('ordBadge').textContent=tot;
  if(!S.cart.length){
    oi.innerHTML='<div class="order-empty"><div style="font-size:38px;opacity:.3">🛒</div><div style="font-size:13px">Panier vide</div></div>';
    calcTot();return;
  }
  oi.innerHTML=S.cart.map(function(it){
    var th=it.img?'<img src="'+it.img+'" style="width:100%;height:100%;object-fit:cover">'
      :getEmoji(it.category,S.settings.sector);
    return '<div class="oitem">'
      +'<div class="oi-img">'+th+'</div>'
      +'<div class="oi-info"><div class="oi-name">'+it.name+'</div><div class="oi-price">'+fmt(it.price)+'</div></div>'
      +'<div class="oi-ctrl"><button class="qb" onclick="chgQty(\''+it.id+'\',-1)">−</button>'
      +'<span class="qv">'+it.qty+'</span>'
      +'<button class="qb" onclick="chgQty(\''+it.id+'\',1)">+</button></div>'
      +'<div class="oi-sub">'+fmt(it.price*it.qty)+'</div>'
      +'<span class="oi-del" onclick="removeCart(\''+it.id+'\')">✕</span></div>';
  }).join('');
  calcTot();
}
function calcTot(){
  var sub=S.cart.reduce(function(a,x){return a+x.price*x.qty;},0);
  var dp=parseFloat(document.getElementById('discInp').value)||0;
  var disc=sub*(dp/100), tax=(sub-disc)*(parseFloat(S.settings.tax)||0)/100, tot=sub-disc+tax;
  document.getElementById('st').textContent=fmt(sub);
  document.getElementById('dt').textContent=disc?'-'+fmt(disc):fmt(0);
  document.getElementById('tt').textContent=fmt(tax);
  document.getElementById('tot').textContent=fmt(tot);
  // Reset rendu lè total chanje
  var box=document.getElementById('rendu-box');
  if(box&&box.classList.contains('show')){
    document.getElementById('renduInp').value='';
    document.getElementById('renduVal').textContent='—';
    document.getElementById('renduVal').className='rendu-val';
  }
}

// ── RENDU MONNAIE ──
function getTotalActuel(){
  var sub=S.cart.reduce(function(a,x){return a+x.price*x.qty;},0);
  var dp=parseFloat(document.getElementById('discInp').value)||0;
  var disc=sub*(dp/100), tax=(sub-disc)*(parseFloat(S.settings.tax)||0)/100;
  return Math.round(sub-disc+tax);
}

function showRenduBox(){
  var box=document.getElementById('rendu-box');
  if(!box) return;
  if(S.cart.length===0){ box.classList.remove('show'); return; }
  box.classList.add('show');
  setTimeout(function(){
    var inp=document.getElementById('renduInp');
    if(inp){ inp.value=''; inp.focus(); }
  },100);
}

function calcRendu(){
  var tot=getTotalActuel();
  var recu=parseFloat(document.getElementById('renduInp').value)||0;
  var valEl=document.getElementById('renduVal');
  if(!recu){ valEl.textContent='—'; valEl.className='rendu-val'; return; }
  var rendu=Math.round(recu-tot);
  var cur=S.settings.currency||'HTG';
  if(rendu<0){
    valEl.textContent=fmt(Math.abs(rendu))+' manke';
    valEl.className='rendu-val err';
  } else if(rendu===0){
    valEl.textContent='Exact ✓';
    valEl.className='rendu-val ok';
  } else {
    valEl.textContent=fmt(rendu);
    valEl.className='rendu-val ok';
  }
}

function setExact(){
  var tot=getTotalActuel();
  document.getElementById('renduInp').value=tot;
  calcRendu();
}

// Version mobile cart sheet
function calcRenduCs(){
  var tot=getTotalActuel();
  var recu=parseFloat(document.getElementById('renduInpCs').value)||0;
  var valEl=document.getElementById('renduValCs');
  if(!recu){ valEl.textContent='—'; valEl.className='rendu-val'; return; }
  var rendu=Math.round(recu-tot);
  if(rendu<0){
    valEl.textContent=fmt(Math.abs(rendu))+' manke';
    valEl.className='rendu-val err';
  } else if(rendu===0){
    valEl.textContent='Exact ✓';
    valEl.className='rendu-val ok';
  } else {
    valEl.textContent=fmt(rendu);
    valEl.className='rendu-val ok';
  }
}

function setExactCs(){
  var tot=getTotalActuel();
  document.getElementById('renduInpCs').value=tot;
  calcRenduCs();
}

// Checkout espèces — vérifie montant reçu
function checkoutCredit(){
  if(!S.cart.length){ notif('Le panier est vide !','err'); return; }
  if(!checkSaleLimit()) return;

  // Modal pou mande non kliyan
  var old = document.getElementById('credit-client-mov');
  if(old) old.remove();

  var mov = document.createElement('div');
  mov.id  = 'credit-client-mov';
  mov.className = 'mov show';

  var inner = document.createElement('div');
  inner.className = 'modal';
  inner.style.maxWidth = '420px';

  var sub = S.cart.reduce(function(a,x){return a+x.price*x.qty;},0);
  var dp  = parseFloat(document.getElementById('discInp').value)||0;
  var disc= sub*(dp/100);
  var tax = (sub-disc)*(parseFloat(S.settings.tax)||0)/100;
  var tot = sub-disc+tax;

  inner.innerHTML = '<h3>📝 Vente à Crédit</h3>'
    + '<div style="background:var(--accent-l);border:1px solid var(--accent-m);border-radius:8px;padding:10px 12px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">'
    + '<span style="font-size:13px;color:var(--text2);">Montant dû</span>'
    + '<span style="font-size:18px;font-weight:800;color:var(--accent-d);">'+fmt(tot)+'</span></div>'
    + '<div class="fg"><label class="flbl">Nom du client *</label>'
    + '<input class="finp" id="credit-client-nom" placeholder="Ex: Jean Pierre" list="clients-list" autocomplete="off">'
    + '<datalist id="clients-list">'
    + S.clients.map(function(cl){ return '<option value="'+cl.name+'">'+(cl.tel?cl.name+' — '+cl.tel:cl.name)+'</option>'; }).join('')
    + '</datalist></div>'
    + '<div class="fg"><label class="flbl">Téléphone</label>'
    + '<input class="finp" id="credit-client-tel" placeholder="509..."></div>'
    + '<div class="fg"><label class="flbl">Note (optionnel)</label>'
    + '<input class="finp" id="credit-client-note" placeholder="Ex: doit payer vendredi..."></div>'
    + '<div class="mfooter" id="credit-footer"></div>';

  mov.appendChild(inner);
  document.body.appendChild(mov);

  // Pré-remplir si client existe dans la liste
  document.getElementById('credit-client-nom').addEventListener('input', function(){
    var nom = this.value.trim();
    var cl  = S.clients.find(function(c){ return c.name.toLowerCase()===nom.toLowerCase(); });
    if(cl && cl.tel) document.getElementById('credit-client-tel').value = cl.tel;
  });

  var btnA = document.createElement('button');
  btnA.className='btn-cancel'; btnA.textContent='Annuler';
  btnA.onclick=function(){mov.remove();};

  var btnC = document.createElement('button');
  btnC.className='btn-g'; btnC.textContent='✅ Confirmer crédit';
  btnC.onclick=function(){
    var nom = document.getElementById('credit-client-nom').value.trim();
    var tel = document.getElementById('credit-client-tel').value.trim();
    var note= document.getElementById('credit-client-note').value.trim();
    if(!nom){ notif('Entrez le nom du client','err'); return; }

    // Sove kliyan si nouvo
    var clExist = S.clients.find(function(cl){ return cl.name.toLowerCase()===nom.toLowerCase(); });
    var clientId = clExist ? clExist.id : null;
    if(!clExist && nom){
      var newCl = {id:uid(), name:nom, tel:tel, addr:'', note:note, createdAt:new Date().toISOString()};
      if(!S.clients) S.clients=[];
      S.clients.push(newCl);
      clientId = newCl.id;
    }

    mov.remove();
    // Pase nan checkout ak info kliyan
    checkout('Crédit', null, 0, {nom:nom, tel:tel, note:note, clientId:clientId});
  };

  document.getElementById('credit-footer').appendChild(btnA);
  document.getElementById('credit-footer').appendChild(btnC);
  mov.addEventListener('click',function(e){if(e.target===mov)mov.remove();});

  setTimeout(function(){ document.getElementById('credit-client-nom').focus(); },200);
}

function checkoutCash(){
  if(!S.cart.length){ notif('Le panier est vide !','err'); return; }
  var tot=getTotalActuel();
  var recu=parseFloat(document.getElementById('renduInp').value)||0;
  if(recu<=0)recu=tot;
  var rendu=Math.round(recu-tot);

  // Si montant saisi et insuffisant — bloquer
  if(recu>0 && rendu<0){
    notif('Montant insuffisant ! Manque '+fmt(Math.abs(rendu)),'err');
    document.getElementById('renduInp').focus();
    return;
  }

  // Sauvegarder rendu dans la vente
  var renduFinal = recu>0 ? rendu : 0;
  checkout('Espèces', recu>0?recu:null, renduFinal);

  // Reset rendu box
  document.getElementById('renduInp').value='';
  document.getElementById('renduVal').textContent='—';
  document.getElementById('renduVal').className='rendu-val';
}

function checkoutCashMobile(){
  if(!S.cart.length){ notif('Le panier est vide !','err'); return; }
  var tot=getTotalActuel();
  var recu=parseFloat(document.getElementById('renduInpCs').value)||0;
  if(recu<=0)recu=tot;
  var rendu=Math.round(recu-tot);

  if(recu>0 && rendu<0){
    notif('Montant insuffisant ! Manque '+fmt(Math.abs(rendu)),'err');
    return;
  }

  checkout('Espèces', recu>0?recu:null, Math.round(recu>0?rendu:0));
  document.getElementById('renduInpCs').value='';
  document.getElementById('renduValCs').textContent='—';
  closeCartSheet();
}
function clearOrd(){
  if(!S.cart.length)return;
  if(!confirm('Vider la commande ?'))return;
  S.cart=[];document.getElementById('discInp').value='';
  renderCart();renderProds();
}

function paymentApiRequest(method,body){
  if(!AUTH_ACCESS_TOKEN||!isAuthSessionValid(AUTH_ACCESS_TOKEN)) return Promise.reject(new Error(paymentText('noAuth')));
  var headers={'Authorization':'Bearer '+AUTH_ACCESS_TOKEN};
  if(body) headers['Content-Type']='application/json';
  return fetch('/.netlify/functions/merchant-payment-methods',{method:method,headers:headers,body:body?JSON.stringify(body):undefined})
    .then(function(response){return response.json().catch(function(){return {};}).then(function(data){if(!response.ok)throw new Error(data.error||paymentText('loadError'));return data;});});
}

function updatePaymentMethodButtons(){
  var activeMethod=false;
  ['moncash','natcash'].forEach(function(provider){
    var method=MERCHANT_PAYMENT_METHODS.find(function(item){return item.provider===provider&&item.active&&item.qr_image_url;});
    if(method)activeMethod=true;
    ['pay-'+provider,'pay-'+provider+'-mobile'].forEach(function(id){var button=document.getElementById(id);if(button)button.style.display=method?'':'none';});
  });
  document.querySelectorAll('.payment-setup-hint').forEach(function(hint){
    hint.hidden=(!PAYMENT_METHODS_LOADED&&!PAYMENT_METHODS_ERROR)||activeMethod;
    var owner=can('settings'),settingsButton=hint.querySelector('button'),ownerMessage=hint.querySelector('[data-payment-i18n="askOwner"]'),setupMessage=hint.querySelector('[data-payment-i18n="setupHint"]');
    var errorMessage=hint.querySelector('[data-payment-i18n="loadError"]');
    if(settingsButton)settingsButton.style.display=owner?'':'none';
    if(errorMessage)errorMessage.hidden=!PAYMENT_METHODS_ERROR;
    if(ownerMessage)ownerMessage.hidden=owner||PAYMENT_METHODS_ERROR;
    if(setupMessage)setupMessage.hidden=!owner||PAYMENT_METHODS_ERROR;
  });
}

function refreshMerchantPaymentMethods(showStatus){
  if(showStatus){var status=document.getElementById('payment-methods-status');if(status)status.textContent=paymentText('loading');}
  return paymentApiRequest('GET').then(function(data){
    MERCHANT_PAYMENT_METHODS=Array.isArray(data.methods)?data.methods:[];
    PAYMENT_METHODS_LOADED=true;
    PAYMENT_METHODS_ERROR=false;
    updatePaymentMethodButtons();
    return MERCHANT_PAYMENT_METHODS;
  }).catch(function(error){
    MERCHANT_PAYMENT_METHODS=[];PAYMENT_METHODS_LOADED=false;PAYMENT_METHODS_ERROR=true;updatePaymentMethodButtons();
    if(showStatus){var status=document.getElementById('payment-methods-status');if(status)status.textContent=error.message||paymentText('loadError');}
    throw error;
  });
}

function loadPaymentMethodSettings(){
  var status=document.getElementById('payment-methods-status');
  if(status)status.textContent=paymentText('loading');
  refreshMerchantPaymentMethods(false).then(function(methods){
    ['moncash','natcash'].forEach(function(provider){
      var method=methods.find(function(item){return item.provider===provider;});
      var account=document.getElementById('pm-'+provider+'-account');
      var phone=document.getElementById('pm-'+provider+'-phone');
      var active=document.getElementById('pm-'+provider+'-active');
      var preview=document.getElementById('pm-'+provider+'-preview');
      var remove=document.getElementById('pm-'+provider+'-delete');
      if(account)account.value=method&&method.account_name||'';
      if(phone)phone.value=method&&method.phone_number||'';
      if(active){active.classList.toggle('on',!!(method&&method.active));active.setAttribute('aria-checked',String(!!(method&&method.active)));}
      if(preview){preview.src=method&&method.qr_preview_url||'';preview.hidden=!(method&&method.qr_preview_url);}
      if(remove)remove.disabled=!(method&&method.qr_image_url);
    });
    if(status)status.textContent='';
  }).catch(function(error){if(status)status.textContent=error.message||paymentText('loadError');});
}

function togglePaymentActive(toggle){
  toggle.classList.toggle('on');
  toggle.setAttribute('aria-checked',String(toggle.classList.contains('on')));
}

function sniffPaymentImage(bytes){
  if(bytes.length>=8&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10)return 'image/png';
  if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if(bytes.length>=12&&String.fromCharCode(bytes[0],bytes[1],bytes[2],bytes[3])==='RIFF'&&String.fromCharCode(bytes[8],bytes[9],bytes[10],bytes[11])==='WEBP')return 'image/webp';
  return '';
}

function encodePaymentImage(file){
  return file.arrayBuffer().then(function(buffer){
    var bytes=new Uint8Array(buffer);
    if(!sniffPaymentImage(bytes))throw new Error(paymentText('fileUnsupported'));
    if(file.size>10*1024*1024)throw new Error(paymentText('fileTooLarge'));
    return createImageBitmap(file);
  }).then(function(bitmap){
    var canvas=document.createElement('canvas'),context=canvas.getContext('2d');
    var attempts=[{size:1400,quality:.92},{size:1100,quality:.86},{size:850,quality:.78},{size:650,quality:.7}],index=0;
    function attempt(){
      var scale=Math.min(1,attempts[index].size/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      context.clearRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      return new Promise(function(resolve){canvas.toBlob(resolve,'image/webp',attempts[index].quality);}).then(function(blob){
        if(!blob)throw new Error(paymentText('imageLoadError'));
        if(blob.size<=2*1024*1024)return blob;
        index++;if(index>=attempts.length)throw new Error(paymentText('fileTooLarge'));
        return attempt();
      });
    }
    return attempt().then(function(blob){bitmap.close();return blob;},function(error){bitmap.close();throw error;});
  });
}

function previewPaymentQr(provider,input){
  var file=input.files&&input.files[0];if(!file)return;
  var preview=document.getElementById('pm-'+provider+'-preview');
  if(preview)preview.hidden=true;
  encodePaymentImage(file).then(function(blob){
    var reader=new FileReader();
    reader.onload=function(){
      if(PENDING_PAYMENT_IMAGES[provider]&&PENDING_PAYMENT_IMAGES[provider].previewUrl)URL.revokeObjectURL(PENDING_PAYMENT_IMAGES[provider].previewUrl);
      var previewUrl=URL.createObjectURL(blob);
      PENDING_PAYMENT_IMAGES[provider]={fileBase64:String(reader.result).split(',')[1],previewUrl:previewUrl};
      if(preview){preview.src=previewUrl;preview.hidden=false;}
    };
    reader.onerror=function(){notif(paymentText('imageLoadError'),'err');};
    reader.readAsDataURL(blob);
  }).catch(function(error){input.value='';notif(error.message||paymentText('imageLoadError'),'err');});
}

function savePaymentMethod(provider){
  var active=document.getElementById('pm-'+provider+'-active').classList.contains('on');
  var old=MERCHANT_PAYMENT_METHODS.find(function(item){return item.provider===provider;});
  if(active&&!PENDING_PAYMENT_IMAGES[provider]&&!(old&&old.qr_image_url)){notif(paymentText('activeRequired'),'err');return;}
  var payload={provider:provider,accountName:document.getElementById('pm-'+provider+'-account').value,phoneNumber:document.getElementById('pm-'+provider+'-phone').value,active:active};
  if(PENDING_PAYMENT_IMAGES[provider])payload.fileBase64=PENDING_PAYMENT_IMAGES[provider].fileBase64;
  var button=document.querySelector('[onclick="savePaymentMethod(\''+provider+'\')"]');
  if(button)button.disabled=true;
  paymentApiRequest('POST',payload).then(function(data){
    MERCHANT_PAYMENT_METHODS=MERCHANT_PAYMENT_METHODS.filter(function(item){return item.provider!==provider;});
    if(data.method)MERCHANT_PAYMENT_METHODS.push(data.method);
    var pending=PENDING_PAYMENT_IMAGES[provider];if(pending&&pending.previewUrl)URL.revokeObjectURL(pending.previewUrl);
    delete PENDING_PAYMENT_IMAGES[provider];
    var fileInput=document.getElementById('pm-'+provider+'-file');if(fileInput)fileInput.value='';
    updatePaymentMethodButtons();loadPaymentMethodSettings();notif(paymentText('saved'),'ok');
  }).catch(function(error){notif(error.message||paymentText('loadError'),'err');}).finally(function(){if(button)button.disabled=false;});
}

function deletePaymentMethod(provider){
  if(!confirm(paymentText('deleteQr')+' ?'))return;
  paymentApiRequest('DELETE',{provider:provider}).then(function(){
    MERCHANT_PAYMENT_METHODS=MERCHANT_PAYMENT_METHODS.filter(function(item){return item.provider!==provider;});
    var pending=PENDING_PAYMENT_IMAGES[provider];if(pending&&pending.previewUrl)URL.revokeObjectURL(pending.previewUrl);
    delete PENDING_PAYMENT_IMAGES[provider];updatePaymentMethodButtons();loadPaymentMethodSettings();notif(paymentText('deleted'),'ok');
  }).catch(function(error){notif(error.message||paymentText('loadError'),'err');});
}

function showPaymentSetupPrompt(){
  var overlay=document.createElement('div');overlay.className='payment-confirm-screen';
  var panel=document.createElement('div');panel.className='payment-confirm-info';panel.style.cssText='max-width:440px;background:var(--surface);border-radius:10px;';
  var message=document.createElement('p');message.textContent=paymentText('setupHint');panel.appendChild(message);
  var actions=document.createElement('div');actions.className='payment-confirm-actions';
  var close=document.createElement('button');close.className='btn-cancel';close.textContent=paymentText('cancel');close.onclick=function(){overlay.remove();};actions.appendChild(close);
  if(can('settings')){var settings=document.createElement('button');settings.className='btn-g';settings.textContent=paymentText('settingsLink');settings.onclick=function(){overlay.remove();nav('payment-methods');};actions.appendChild(settings);}
  overlay.appendChild(panel);panel.appendChild(actions);document.body.appendChild(overlay);
}

function beginDigitalPayment(provider){
  if(document.getElementById('cartSheet').classList.contains('open'))closeCartSheet();
  refreshMerchantPaymentMethods(false).then(function(methods){
    var method=methods.find(function(item){return item.provider===provider&&item.active&&item.qr_image_url&&item.qr_preview_url;});
    if(!method){showPaymentSetupPrompt();return;}
    if(!S.cart.length){notif('Le panier est vide !','err');return;}
    showDigitalPaymentConfirmation(method);
  }).catch(function(error){notif(error.message||paymentText('loadError'),'err');});
}

function showDigitalPaymentConfirmation(method){
  var provider=method.provider,overlay=document.createElement('div');overlay.className='payment-confirm-screen';
  var card=document.createElement('div');card.className='payment-confirm-card';
  var qrWrap=document.createElement('div');qrWrap.className='payment-confirm-qr';
  var image=document.createElement('img');image.src=method.qr_preview_url;image.alt=provider==='moncash'?'MonCash QR':'NatCash QR';qrWrap.appendChild(image);
  var info=document.createElement('div');info.className='payment-confirm-info';
  var title=document.createElement('h2');title.textContent=provider==='moncash'?'MonCash':'NatCash';info.appendChild(title);
  if(method.account_name){var account=document.createElement('div');account.textContent=paymentText('account')+': '+method.account_name;info.appendChild(account);}
  if(method.phone_number){var phone=document.createElement('div');phone.textContent=paymentText('phone')+': '+method.phone_number;info.appendChild(phone);}
  var amountLabel=document.createElement('div');amountLabel.textContent=paymentText('amount');info.appendChild(amountLabel);
  var amount=document.createElement('div');amount.className='payment-confirm-amount';amount.textContent=fmt(getTotalActuel());info.appendChild(amount);
  var referenceLabel=document.createElement('label');referenceLabel.className='flbl';referenceLabel.htmlFor='digital-payment-reference';referenceLabel.textContent=paymentText('reference');info.appendChild(referenceLabel);
  var reference=document.createElement('input');reference.id='digital-payment-reference';reference.className='finp';reference.maxLength=100;reference.placeholder=paymentText('referencePlaceholder');info.appendChild(reference);
  var warning=document.createElement('div');warning.className='payment-confirm-warning';warning.textContent=paymentText('warning');info.appendChild(warning);
  var actions=document.createElement('div');actions.className='payment-confirm-actions';
  var cancel=document.createElement('button');cancel.className='btn-cancel';cancel.textContent=paymentText('cancel');cancel.onclick=function(){overlay.remove();};
  var confirmButton=document.createElement('button');confirmButton.className='btn-g';confirmButton.textContent=paymentText('received');confirmButton.onclick=function(){
    var paymentMethod=provider==='moncash'?'MonCash':'NatCash';
    overlay.remove();checkout(paymentMethod,null,0,null,{confirmed:true,reference:reference.value.trim()});
  };
  actions.appendChild(cancel);actions.appendChild(confirmButton);info.appendChild(actions);
  card.appendChild(qrWrap);card.appendChild(info);overlay.appendChild(card);document.body.appendChild(overlay);
}

function salePaymentMethod(sale){
  if(sale.payment_method)return sale.payment_method;
  var method=String(sale.method||'').toLowerCase();
  if(method==='espèces'||method==='especes'||method==='cash')return 'cash';
  if(method==='moncash')return 'moncash';
  if(method==='natcash')return 'natcash';
  return 'other';
}
function salePaymentLabel(sale){
  var method=salePaymentMethod(sale);
  if(method==='cash')return paymentText('cash');
  if(method==='moncash')return 'MonCash';
  if(method==='natcash')return 'NatCash';
  return sale.method||'';
}

// ── CHECKOUT ──
function checkout(method, montantRecu, rendu, clientInfo, paymentDetails){
  if((method==='MonCash'||method==='NatCash')&&!(paymentDetails&&paymentDetails.confirmed)){beginDigitalPayment(method.toLowerCase());return;}
  if(!S.cart.length){notif('Le panier est vide !','err');return;}
  if(!checkSaleLimit()) return;
  var sub=S.cart.reduce(function(a,x){return a+x.price*x.qty;},0);
  var dp=parseFloat(document.getElementById('discInp').value)||0;
  var disc=sub*(dp/100),tax=(sub-disc)*(parseFloat(S.settings.tax)||0)/100,total=sub-disc+tax;
  var paymentKind=salePaymentMethod({method:method});
  S.cart.forEach(function(it){var p=S.products.find(function(x){return x.id===it.id;});if(p&&p.stock!==999)p.stock=Math.max(0,p.stock-it.qty);});
  var sale={
    id:uid(), num:S.sales.length+1, date:new Date().toISOString(),
    items:S.cart.slice(), subtotal:sub, discount:disc, tax:tax, total:total,
    method:method, cashier:S.settings.cashier||'Caissier',
    cashierUserId:AUTH_USER_ID,cashierName:CURRENT_MEMBERSHIP?CURRENT_MEMBERSHIP.name:'',
    cashierRole:CURRENT_MEMBERSHIP?CURRENT_MEMBERSHIP.role:'',syncPending:true,
    payment_method:paymentKind==='other'?null:paymentKind,
    payment_reference:paymentDetails&&paymentDetails.reference||null,
    confirmed_by:paymentKind!=='other'?(S.settings.cashier||'Caissier'):null,
    confirmed_at:paymentKind!=='other'?new Date().toISOString():null,
    montantRecu: montantRecu||null,
    rendu: rendu||0,
    clientNom:  clientInfo ? clientInfo.nom  : null,
    clientTel:  clientInfo ? clientInfo.tel  : null,
    clientNote: clientInfo ? clientInfo.note : null,
    clientId:   clientInfo ? clientInfo.clientId : null
  };
  S.sales.unshift(sale); save();
  // Sync vant nan cloud pou lòt aparèy wè li
  setTimeout(function(){ syncSaleToCloud(sale); }, 500);
  // Verifye stock apre chak vant
  setTimeout(checkStockAfterSale, 800);
  // Sync vant nan Supabase si Premium (pou multi-aparèy)
  if(S.settings.plan === 'premium'){
    var userEmail2 = getSessionUserEmail();
    if(userEmail2) setTimeout(function(){ pushBizDataToSupabase(userEmail2); }, 1500);
  }
  showRecu(sale);
  S.cart=[]; document.getElementById('discInp').value='';
  // Reset rendu box
  var rb=document.getElementById('rendu-box');
  if(rb){ rb.classList.remove('show'); }
  renderCart(); renderProds();
  // Notif avec rendu si espèces
  if(method==='Espèces' && rendu>0){
    notif('✅ Vente #'+sale.num+' — Rendu : '+fmt(rendu),'ok');
  } else {
    notif('✅ Vente #'+sale.num+' – '+fmt(total),'ok');
  }
}

// ── REÇU ──
function showRecu(sale){
  var d=new Date(sale.date);
  var ds=d.toLocaleDateString('fr-FR')+' '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  var h='<div class="receipt"><div class="r-logo">'+(S.settings.bizname||'Konektem')+'</div>'
    +'<div class="r-sub">'+ds+' · Vente #'+sale.num+'</div><div class="r-sub">Caissier: '+sale.cashier+'</div>'
    +(sale.clientNom?'<div class="r-sub" style="font-weight:700">Client: '+sale.clientNom+(sale.clientTel?' · '+sale.clientTel:'')+'</div>':'')
    +'<div class="r-div"></div>';
  sale.items.forEach(function(i){h+='<div class="r-row"><span>'+i.name+' ×'+i.qty+'</span><span>'+fmt(i.price*i.qty)+'</span></div>';});
  h+='<div class="r-div"></div><div class="r-row"><span>Sous-total</span><span>'+fmt(sale.subtotal)+'</span></div>'
    +(sale.discount?'<div class="r-row"><span>Remise</span><span>-'+fmt(sale.discount)+'</span></div>':'')
    +(sale.tax?'<div class="r-row"><span>Taxe</span><span>'+fmt(sale.tax)+'</span></div>':'')
    +'<div class="r-div"></div><div class="r-row r-tot"><span>TOTAL</span><span>'+fmt(sale.total)+'</span></div>'
    +'<div class="r-row"><span>Paiement</span><span>'+salePaymentLabel(sale)+'</span></div>'
    +(sale.clientNom&&sale.method==='Crédit'?'<div class="r-row" style="border-top:1px dashed #ddd;margin-top:4px;padding-top:4px;"><span style="font-weight:700">Doit payer</span><span style="font-weight:700;color:#ef4444;">'+fmt(sale.total)+'</span></div>'+( sale.clientNote?'<div class="r-row"><span>Note</span><span>'+sale.clientNote+'</span></div>':''):'')
    +(sale.montantRecu?'<div class="r-row"><span>Reçu</span><span>'+fmt(sale.montantRecu)+'</span></div>':'')
    +(sale.rendu>0?'<div class="r-row r-tot" style="color:#16a34a"><span>Rendu</span><span>'+fmt(sale.rendu)+'</span></div>':'')
    +'<div class="r-div"></div><div class="r-foot">'+(S.settings.receiptmsg||'Merci pour votre confiance !')+'</div></div>';
  document.getElementById('recContent').innerHTML=h;
  document.getElementById('recMov').classList.add('show');
  // Store pour impression 80mm
  window._currentReceipt = sale;
}
function print80mm(){ if(window._currentReceipt) printReceipt80mm(window._currentReceipt); else notif('Aucun reçu disponible','err'); }
function shareReceipt(){
  var sale=window._currentReceipt;
  if(!sale){notif('Aucun reçu disponible','err');return;}
  var lines=[
    S.settings.bizname||'Konektem',
    'Vente #'+sale.num+' · '+new Date(sale.date).toLocaleString('fr-FR'),
    'Caissier: '+sale.cashier,
    ''
  ];
  sale.items.forEach(function(item){lines.push(item.name+' ×'+item.qty+' — '+fmt(item.price*item.qty));});
  lines.push('', 'Total: '+fmt(sale.total), 'Paiement: '+salePaymentLabel(sale));
  if(sale.montantRecu)lines.push('Reçu: '+fmt(sale.montantRecu));
  if(sale.rendu>0)lines.push('Rendu: '+fmt(sale.rendu));
  lines.push('', S.settings.receiptmsg||'Merci pour votre confiance !');
  var text=lines.join('\n');
  if(navigator.share){
    navigator.share({title:'Reçu de vente #'+sale.num,text:text}).catch(function(error){
      if(error.name!=='AbortError')notif('Impossible de partager le reçu.','err');
    });
    return;
  }
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(function(){notif('Reçu copié pour le partager.','ok');})
      .catch(function(){notif('Impossible de copier le reçu.','err');});
    return;
  }
  notif('Le partage du reçu n’est pas disponible sur cet appareil.','err');
}

// ── INVENTORY ──
function renderInv(){
  var q=(document.getElementById('invQ')?document.getElementById('invQ').value:'').toLowerCase();
  var cf=(document.getElementById('invCatF')?document.getElementById('invCatF').value:'');
  var body=document.getElementById('invBody');
  var list=S.products.filter(function(p){
    return (!q||(p.name.toLowerCase().indexOf(q)>-1)||(p.category.toLowerCase().indexOf(q)>-1))&&(!cf||p.category===cf);
  });
  if(!list.length){body.innerHTML='<tr><td colspan="8" style="text-align:center;color:var(--text3);padding:20px">Aucun article</td></tr>';return;}
  body.innerHTML=list.map(function(p){
    var st=p.stock===0?'<span class="bdg bdg-out">Épuisé</span>':(p.stock<=(p.lowStock||5)?'<span class="bdg bdg-low">Bas</span>':'<span class="bdg bdg-ok">OK</span>');
    var src=p.source==='api'?'<span class="bdg bdg-api">API</span>':(p.source==='csv'?'<span class="bdg bdg-csv">CSV</span>':'<span class="bdg bdg-man">Manuel</span>');
    var th=p.img?'<img src="'+p.img+'" style="width:28px;height:28px;border-radius:4px;object-fit:cover">'
      :'<span style="font-size:18px">'+getEmoji(p.category,S.settings.sector)+'</span>';
    return '<tr><td><div style="display:flex;align-items:center;gap:7px">'+th
      +'<div><strong>'+p.name+'</strong>'+(p.barcode?'<br><small style="color:var(--text3)">'+p.barcode+'</small>':'')+'</div></div></td>'
      +'<td>'+p.category+'</td><td>'+fmt(p.price)+'</td><td>'+(p.cost?fmt(p.cost):'-')+'</td>'
      +'<td><strong>'+p.stock+'</strong></td><td>'+src+'</td><td>'+st+'</td>'
      +'<td><button class="abt" onclick="openProdMod(\''+p.id+'\')">✏️</button>'
      +'<button class="abt del" onclick="delProd(\''+p.id+'\')">🗑️</button></td></tr>';
  }).join('');
}
function openProdMod(id){
  if(!can('articles')){notif('Accès refusé.','err');return;}
  if(!id&&!checkArticleLimit()) return;
  S.editProd=id||null; S.curImg='';
  var sel=document.getElementById('fcat');
  sel.innerHTML=S.categories.map(function(c){return '<option>'+c+'</option>';}).join('');
  if(id){
    var p=S.products.find(function(x){return x.id===id;});
    document.getElementById('prodMTitle').textContent='Modifier Article';
    document.getElementById('fn').value=p.name;
    document.getElementById('fp').value=p.price;
    document.getElementById('fc').value=p.cost||'';
    document.getElementById('fst').value=p.stock;
    document.getElementById('fls').value=p.lowStock||5;
    document.getElementById('fb').value=p.barcode||'';
    document.getElementById('fimgU').value=p.img&&!p.img.startsWith('data:')?p.img:'';
    sel.value=p.category;
    if(p.img)showImgPrev(p.img);else resetImgPrev();
    if(S.settings.sector==='pharmacie'){
      document.getElementById('f-dci').value=p.dci||'';
      document.getElementById('f-dos').value=p.dosage||'';
      document.getElementById('f-for').value=p.forme||'';
      document.getElementById('f-exp').value=p.expiry||'';
      document.getElementById('f-ord').value=p.ordo?'1':'0';
      document.getElementById('f-lab').value=p.labo||'';
    }
  } else {
    document.getElementById('prodMTitle').textContent='Nouvel Article';
    ['fn','fp','fc','fst','fls','fb','fimgU'].forEach(function(x){document.getElementById(x).value='';});
    resetImgPrev();
  }
  document.getElementById('prodMov').classList.add('show');
}
function saveProd(){
  if(!can('articles')){notif('Accès refusé.','err');return;}
  var name=document.getElementById('fn').value.trim();
  var price=parseFloat(document.getElementById('fp').value);
  if(!name||isNaN(price)){notif('Nom et prix obligatoires !','err');return;}
  var imgVal=S.curImg||document.getElementById('fimgU').value.trim();
  var data={name:name,price:price,cost:parseFloat(document.getElementById('fc').value)||0,
    stock:parseInt(document.getElementById('fst').value)||0,lowStock:parseInt(document.getElementById('fls').value)||5,
    category:document.getElementById('fcat').value,barcode:document.getElementById('fb').value.trim(),
    img:imgVal,icon:'',source:'manual',connType:''};
  if(S.settings.sector==='pharmacie'){
    data.dci=document.getElementById('f-dci').value.trim();
    data.dosage=document.getElementById('f-dos').value.trim();
    data.forme=document.getElementById('f-for').value;
    data.expiry=document.getElementById('f-exp').value;
    data.ordo=document.getElementById('f-ord').value==='1';
    data.labo=document.getElementById('f-lab').value.trim();
  }
  if(S.editProd){var i=S.products.findIndex(function(x){return x.id===S.editProd;});if(i>=0){var oldProd=S.products[i];if(oldProd.price!==data.price)addPriceHistory(S.editProd,oldProd.price,data.price);S.products[i]=Object.assign({},oldProd,data);}}
  else S.products.push(Object.assign({id:uid()},data));
  save();renderInv();renderProds();renderCatBar();
  closeMov('prodMov');notif('✅ Article enregistré !','ok');
  setTimeout(syncProductsToCloud, 1000);
  // Sync atik si Premium
  if(S.settings.plan === 'premium'){
    var ueml = getSessionUserEmail();
    if(ueml) setTimeout(function(){ pushBizDataToSupabase(ueml); }, 2000);
  }
}
function delProd(id){
  if(!can('articles')){notif('Accès refusé.','err');return;}
  if(!confirm('Supprimer cet article ?'))return;
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_products?id=eq.'+encodeURIComponent(id)
    +'&business_id=eq.'+encodeURIComponent(CURRENT_BIZ_ID),{method:'DELETE'})
  .then(function(response){
    if(!response.ok)throw new Error('Suppression refusée ('+response.status+').');
    S.products=S.products.filter(function(product){return product.id!==id;});
    save();renderInv();renderProds();notif('🗑️ Article supprimé','ok');
  }).catch(function(error){notif('❌ '+error.message,'err');});
}
// ── IMAGEKIT CONFIG ──

function handleImg(inp){
  var f=inp.files[0]; if(!f) return;
  if(f.size>5*1024*1024){ notif('Photo trop grande ! Max 5MB','err'); return; }
  // Aperçu local immédiat pendant l'upload
  var reader=new FileReader();
  reader.onload=function(e){
    showImgPrev(e.target.result);
    S.curImg=e.target.result; // fallback base64 pendant upload
  };
  reader.readAsDataURL(f);
  // Upload vers ImageKit
  uploadToImageKit(f);
}

function uploadToImageKit(file){
  var zone = document.getElementById('imgZ');
  if(zone) zone.style.opacity = '0.6';
  notif('⬆️ Upload en cours...', 'inf');

  var fileName = 'konektem_' + Date.now() + '_' + file.name.replace(/[^a-zA-Z0-9.]/g,'_');

  // Convertir en base64 → envoyer à Netlify Function
  var reader = new FileReader();
  reader.onload = function(e) {
    fetch('/.netlify/functions/imagekit-upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: e.target.result, fileName: fileName })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if(data.success && data.url) {
        S.curImg = data.url;
        showImgPrev(data.url);
        document.getElementById('fimgU').value = data.url;
        notif('✅ Photo uploadée sur ImageKit !', 'ok');
      } else {
        notif('⚠️ Upload: ' + (data.error || 'erreur inconnue'), 'err');
        // curImg garde le base64 comme fallback
      }
      if(zone) zone.style.opacity = '1';
    })
    .catch(function(err) {
      notif('❌ Erreur upload: ' + err.message, 'err');
      if(zone) zone.style.opacity = '1';
    });
  };
  reader.readAsDataURL(file);
}
function prevUrl(){var u=document.getElementById('fimgU').value.trim();if(u){showImgPrev(u);S.curImg='';}else resetImgPrev();}
function showImgPrev(src){document.getElementById('imgPrev').src=src;document.getElementById('imgPrev').style.display='block';document.getElementById('imgPh').style.display='none';document.getElementById('imgZ').classList.add('filled');}
function resetImgPrev(){document.getElementById('imgPrev').style.display='none';document.getElementById('imgPh').style.display='';document.getElementById('imgZ').classList.remove('filled');}

// ── INTEGRATION ──
function parseApiProds(data,cType){
  var list=Array.isArray(data)?data:(data.products||data.items||data.data||[]);
  return list.map(function(item){
    return {id:uid(),name:item.name||item.title||item.nom||'Article',
      price:parseFloat(item.price||item.pri||item.regular_price||0),
      cost:parseFloat(item.cost||item.koute||0),
      stock:parseInt(item.stock||item.stock_quantity||item.quantite||0),
      lowStock:parseInt(item.low_stock_alert||5),
      category:item.category||(item.categories&&item.categories[0]&&item.categories[0].name)||'Importé',
      img:item.image||item.img||(item.images&&item.images[0]&&item.images[0].src)||'',
      barcode:item.barcode||item.sku||'',
      dci:item.dci||'',dosage:item.dosage||'',forme:item.forme||'',
      ordo:item.ordo||false,labo:item.labo||'',expiry:item.expiry||'',
      icon:'',source:'api',connType:cType};
  }).filter(function(p){return p.name&&p.price>=0;});
}
function fetchAndImport(url,name,type,apiKey){
  notif('🔄 Connexion en cours...','inf');

  // Itilize Netlify Function kòm proxy — bypasse CORS
  fetch('/.netlify/functions/fetch-products',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ url:url, key:apiKey||'' })
  })
  .then(function(r){ return r.json(); })
  .then(function(resp){
    if(!resp.success) throw new Error(resp.error||'Erreur serveur');
    var data = resp.data;
    var prods = parseApiProds(data, type);
    if(!prods.length) throw new Error('Aucun produit trouvé dans la réponse');

    S.products = S.products.filter(function(p){ return !(p.source==='api' && p.connType===type); });
    S.products = S.products.concat(prods);
    prods.forEach(function(p){
      if(p.category && S.categories.indexOf(p.category)===-1) S.categories.push(p.category);
    });
    S.connections = S.connections.filter(function(c){ return c.type!==type; });
    S.connections.push({
      type:type, url:url, name:name,
      apiKey: apiKey||'',
      lastSync: new Date().toISOString(),
      count: prods.length
    });
    save(); renderInteg(); renderProds(); renderCatBar();
    notif('✅ '+prods.length+' articles importés depuis '+name,'ok');
  })
  .catch(function(err){
    notif('❌ Erreur: '+err.message,'err');
    console.error('[fetchAndImport]', err);
  });
}

function connectSrc(type){
  var url = document.getElementById(type+'-url').value.trim();
  var key = document.getElementById(type+'-key').value.trim();
  if(!url){ notif('Entrez l URL API','err'); return; }
  var btn = document.getElementById(type+'-mbtn');
  if(btn){ btn.disabled=true; btn.textContent='⏳ Connexion...'; }
  fetchAndImport(url, 'Boutique Piyay', type, key);
  setTimeout(function(){
    var b=document.getElementById(type+'-mbtn');
    if(b){ b.disabled=false; b.textContent='🔌 Connecter & Importer'; }
  }, 8000);
}

function connectCustom(){
  var url  = document.getElementById('custom-url').value.trim();
  var name = document.getElementById('custom-name').value.trim() || 'Boutique';
  var key  = document.getElementById('custom-key') ? document.getElementById('custom-key').value.trim() : '';
  if(!url){ notif('Entrez l URL API','err'); return; }
  fetchAndImport(url, name, 'custom_'+Date.now(), key);
}
function refreshSrc(type){var conn=S.connections.find(function(x){return x.type===type;});if(conn)fetchAndImport(conn.url,conn.name,type,conn.apiKey||'');}
function disconnectSrc(type){
  S.connections=S.connections.filter(function(c){return c.type!==type;});
  S.products=S.products.filter(function(p){return !(p.source==='api'&&p.connType===type);});
  save();renderInteg();renderProds();renderCatBar();notif('Boutique déconnectée');
}
function renderInteg(){
  var pc=S.connections.find(function(c){return c.type==='piyay';});
  var ps=document.getElementById('igst-piyay');
  var mb=document.getElementById('piyay-mbtn'),rb=document.getElementById('piyay-rbtn'),db=document.getElementById('piyay-dbtn');
  var ic=document.getElementById('igc-piyay'),pv=document.getElementById('piyay-prev');
  if(pc){
    if(ps)ps.innerHTML='<span class="conn-pill"><span class="conn-dot"></span>Connecté</span>';
    if(mb)mb.style.display='none';if(rb)rb.style.display='block';if(db)db.style.display='block';
    if(ic)ic.classList.add('conn');
    if(pv){var d=new Date(pc.lastSync);pv.innerHTML='<div class="conn-pill"><span class="conn-dot"></span>'+pc.count+' articles · Sync: '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+'</div>';}
  } else {
    if(ps)ps.innerHTML='';if(mb)mb.style.display='block';if(rb)rb.style.display='none';if(db)db.style.display='none';
    if(ic)ic.classList.remove('conn');if(pv)pv.innerHTML='';
  }
  var sd=document.getElementById('conn-srcs');
  if(S.connections.length){
    sd.innerHTML='<div class="sec-t">✅ Sources connectées</div>'+S.connections.map(function(c){
      var d=new Date(c.lastSync);
      return '<div class="hcard" style="cursor:default">'
        +'<div style="font-size:18px">'+(c.type==='piyay'?'🏪':'🌐')+'</div>'
        +'<div class="hc-info"><div class="hc-items">'+c.name+'</div>'
        +'<div class="hc-date">'+c.url+'</div>'
        +'<div class="hc-meth">'+c.count+' articles · Sync: '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+'</div></div>'
        +'<button class="abt del" onclick="disconnectSrc(\''+c.type+'\')">Déconnecter</button></div>';
    }).join('');
  } else sd.innerHTML='';
}
function handleCSV(inp){
  var f=inp.files[0];if(!f)return;
  var r=new FileReader();r.onload=function(e){
    var lines=e.target.result.trim().split('\n');if(lines.length<2){notif('CSV invalide','err');return;}
    var headers=lines[0].split(',').map(function(h){return h.trim().toLowerCase().replace(/"/g,'');});
    var rows=[];
    for(var i=1;i<lines.length;i++){
      var cols=lines[i].split(',').map(function(c){return c.trim().replace(/"/g,'');});
      var obj={};headers.forEach(function(h,j){obj[h]=cols[j]||'';});
      if(obj.nom||obj.name||obj.titre||obj.title)rows.push(obj);
    }
    S.csvBuf=rows;
    var pv='<div class="csv-prev"><div class="csv-r hdr"><span>Nom</span><span>Prix</span><span>Stock</span></div>';
    rows.slice(0,6).forEach(function(r){pv+='<div class="csv-r"><span>'+(r.nom||r.name||'?')+'</span><span>'+(r.prix||r.price||r.pri||0)+' HTG</span><span>'+(r.stock||0)+'</span></div>';});
    if(rows.length>6)pv+='<div style="padding:3px 5px;font-size:11px;color:var(--text3)">...et '+(rows.length-6)+' autres</div>';
    pv+='</div><div style="font-size:12px;color:var(--accent);margin-top:6px;font-weight:700">✅ '+rows.length+' articles trouvés</div>';
    document.getElementById('csvPrev').innerHTML=pv;
    document.getElementById('csv-ibtn').style.display='block';
  };r.readAsText(f);
}
function importCSV(){
  if(!S.csvBuf||!S.csvBuf.length){notif('Aucune donnée CSV','err');return;}
  var prods=S.csvBuf.map(function(r){
    return {id:uid(),name:r.nom||r.name||r.titre||r.title||'Article',
      price:parseFloat(r.prix||r.price||r.pri||0),cost:parseFloat(r.cout||r.cost||r.koute||0),
      stock:parseInt(r.stock||r.quantite||0),lowStock:parseInt(r.alerte||r.alert||5),
      category:r.categorie||r.category||r.kategori||'Importé',
      img:r.photo||r.image||r.img||'',barcode:r.code||r.barcode||r.reference||'',
      icon:'',source:'csv',connType:'csv'};
  }).filter(function(p){return p.name&&p.price>=0;});
  prods.forEach(function(p){if(S.categories.indexOf(p.category)===-1)S.categories.push(p.category);});
  S.products=S.products.concat(prods);S.csvBuf=[];save();
  document.getElementById('csvPrev').innerHTML='';document.getElementById('csv-ibtn').style.display='none';
  renderProds();renderCatBar();notif('✅ '+prods.length+' articles importés via CSV','ok');
}
function dlCSV(){
  var csv='nom,prix,cout,stock,categorie,code\nRiz blanc,150,100,50,Épicerie,SKU001\nHuile 1L,400,280,20,Épicerie,SKU002\n';
  var b=new Blob([csv],{type:'text/csv'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='modele-articles.csv';a.click();
}

// ── HISTORY ──
function renderRecu(){
  var body=document.getElementById('recuBody');
  var tot=S.sales.reduce(function(a,s){return a+s.total;},0);
  document.getElementById('recuStats').textContent=S.sales.length+' ventes · Total: '+fmt(tot);
  if(!S.sales.length){
    body.innerHTML='<div style="color:var(--text3);text-align:center;padding:40px">Aucune vente enregistrée</div>';
    return;
  }
  var mc={'Espèces':'bdg-cash','Carte':'bdg-card','MonCash':'bdg-mc','NatCash':'bdg-nc','Crédit':'bdg-cred'};
  body.innerHTML='';
  S.sales.forEach(function(s){
    var d=new Date(s.date);
    var ds=d.toLocaleDateString('fr-FR')+' '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
    var card=document.createElement('div');
    card.className='hcard';
    card.innerHTML='<div class="hc-num">#'+s.num+'</div>'
      +'<div class="hc-info">'
        +'<div class="hc-date">📅 '+ds+(s.locked?'<span style="font-size:11px;color:var(--text3);margin-left:4px;">🔒</span>':'')+(s.rembourse?'<span style="font-size:11px;color:#ef4444;margin-left:4px;">🔄 Remboursé</span>':'')+'</div>'
        +'<div class="hc-items">'+s.items.map(function(i){return i.name;}).join(', ')+'</div>'
        +'<div class="hc-meth"><span class="bdg '+(mc[s.method]||'')+'">'+salePaymentLabel(s)+'</span> · '+s.cashier+'</div>'
      +'</div>'
      +'<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">'
        +'<div class="hc-tot">'+fmt(s.total)+'</div>'
        +'<div id="acts-'+s.id+'"></div>'
      +'</div>';

    // Klike pou wè detay
    (function(sid){ card.onclick=function(){ viewSale(sid); }; })(s.id);
    body.appendChild(card);

    // Boutons via DOM (evite apostròf)
    var acts=document.getElementById('acts-'+s.id);
    if(!s.isRetour && !s.rembourse){
      var btnR=document.createElement('button');
      btnR.className='abt'; btnR.textContent='↩️ Retour';
      btnR.style.cssText='font-size:11px;padding:4px 7px;';
      (function(sid){ btnR.onclick=function(e){ e.stopPropagation(); openRetourModal(sid); }; })(s.id);
      acts.appendChild(btnR);
    }
    if(can('supprime_vente')){
      var btnD=document.createElement('button');
      btnD.className='abt del'; btnD.textContent='🗑️';
      btnD.style.cssText='font-size:11px;padding:4px 7px;';
      (function(sid){ btnD.onclick=function(e){ e.stopPropagation(); deleteSale(sid); }; })(s.id);
      acts.appendChild(btnD);
    }
  });
}
// ══════════════════════════════════════════════════
// FONKSYON FOURNISSEURS
// ══════════════════════════════════════════════════
function openFournisseurModal(id){
  if(!can('fournisseurs')){notif('Accès refusé.','err');return;}
  S.editFourn = id || null;
  var fourn = id ? (S.fournisseurs||[]).find(function(f){return f.id===id;}) : null;
  var old2 = document.getElementById('fourn-mov');
  if(old2) old2.remove();
  var mov = document.createElement('div');
  mov.id='fourn-mov'; mov.className='mov show';
  var box = document.createElement('div');
  box.className='modal'; box.style.maxWidth='420px';
  box.innerHTML='<h3>'+(id?'Modifier':'Ajouter')+' Fournisseur</h3>'
    +'<div class="fg"><label class="flbl">Nom *</label><input class="finp" id="fn-nom" placeholder="Ex: Maison Michel"></div>'
    +'<div class="f2"><div class="fg"><label class="flbl">Téléphone</label><input class="finp" id="fn-tel" placeholder="509..."></div>'
    +'<div class="fg"><label class="flbl">Email</label><input class="finp" id="fn-email" placeholder="email@..."></div></div>'
    +'<div class="fg"><label class="flbl">Adresse</label><input class="finp" id="fn-addr" placeholder="Adresse..."></div>'
    +'<div class="mfooter" id="fourn-footer"></div>';
  if(fourn){
    setTimeout(function(){
      var nm=document.getElementById('fn-nom');if(nm)nm.value=fourn.nom||'';
      var tl=document.getElementById('fn-tel');if(tl)tl.value=fourn.tel||'';
      var em=document.getElementById('fn-email');if(em)em.value=fourn.email||'';
      var ad=document.getElementById('fn-addr');if(ad)ad.value=fourn.addr||'';
    },50);
  }
  var btnC=document.createElement('button'); btnC.className='btn-cancel'; btnC.textContent='Annuler';
  btnC.onclick=function(){mov.remove();};
  var btnS=document.createElement('button'); btnS.className='btn-g'; btnS.textContent='Enregistrer';
  btnS.onclick=saveFournisseur;
  var footer=box.querySelector('#fourn-footer');
  footer.appendChild(btnC); footer.appendChild(btnS);
  mov.appendChild(box);
  mov.addEventListener('click',function(e){if(e.target===mov)mov.remove();});
  document.body.appendChild(mov);
  setTimeout(function(){var nm=document.getElementById('fn-nom');if(nm)nm.focus();},150);
}

function saveFournisseur(){
  if(!can('fournisseurs')){notif('Accès refusé.','err');return;}
  var nom=(document.getElementById('fn-nom')||{}).value||'';
  nom=nom.trim();
  if(!nom){notif('Nom obligatoire','err');return;}
  if(!S.fournisseurs)S.fournisseurs=[];
  var data={
    nom:nom,
    tel:((document.getElementById('fn-tel')||{}).value||''),
    email:((document.getElementById('fn-email')||{}).value||''),
    addr:((document.getElementById('fn-addr')||{}).value||'')
  };
  if(S.editFourn){
    var i=S.fournisseurs.findIndex(function(f){return f.id===S.editFourn;});
    if(i>=0)S.fournisseurs[i]=Object.assign({},S.fournisseurs[i],data);
    S.editFourn=null;
  } else {
    S.fournisseurs.push(Object.assign({id:uid()},data));
  }
  save();renderFournisseurs();
  var mov=document.getElementById('fourn-mov');if(mov)mov.remove();
  notif('Fournisseur enregistré','ok');
}

function renderFournisseurs(){
  var el=document.getElementById('fourn-body');
  if(!el)return;
  var fourns=S.fournisseurs||[];
  if(!fourns.length){
    el.innerHTML='<tr><td colspan="5" style="text-align:center;color:var(--text3);padding:20px">Aucun fournisseur</td></tr>';
    return;
  }
  el.innerHTML='';
  fourns.forEach(function(f){
    var total=(S.achats||[]).filter(function(a){return a.fournisseurId===f.id;}).reduce(function(s,a){return s+(a.total||0);},0);
    var tr=document.createElement('tr');
    tr.innerHTML='<td><strong>'+f.nom+'</strong></td><td>'+(f.tel||'—')+'</td><td>'+(f.email||'—')+'</td><td>'+fmt(total)+'</td><td></td>';
    var actTd=tr.cells[4];
    var btnA=document.createElement('button'); btnA.className='abt'; btnA.textContent='+ Achat';
    (function(fid){btnA.onclick=function(){openAchatModal(fid);};})(f.id);
    var btnE=document.createElement('button'); btnE.className='abt'; btnE.textContent='✏️'; btnE.style.marginLeft='3px';
    (function(fid){btnE.onclick=function(){openFournisseurModal(fid);};})(f.id);
    var btnD=document.createElement('button'); btnD.className='abt del'; btnD.textContent='🗑️'; btnD.style.marginLeft='3px';
    (function(fid){btnD.onclick=function(){if(confirm('Supprimer ?')){S.fournisseurs=(S.fournisseurs||[]).filter(function(x){return x.id!==fid;});save();renderFournisseurs();}};})(f.id);
    actTd.appendChild(btnA); actTd.appendChild(btnE); actTd.appendChild(btnD);
    el.appendChild(tr);
  });
}



// ══════════════════════════════════════════════════════════
// FONKSYON KONPLÈ — TOUT SA KI TE MANKE
// ══════════════════════════════════════════════════════════

// ── PÈMISYON PAR ROLE ──
var ROLE_PERMS = {
  caissier:{ vente:true,panier:true,moncash:true,articles:false,backoffice:false,finance:false,employes:false,fournisseurs:false,settings:false,import:false,remboursement:false,clients:true,export:false,supprime_vente:false },
  vendeur:{ vente:true,panier:true,moncash:true,articles:false,backoffice:false,finance:false,employes:false,fournisseurs:false,settings:false,import:false,remboursement:false,clients:false,export:false,supprime_vente:false },
  gerant:{ vente:true,panier:true,moncash:true,articles:true,backoffice:true,finance:true,employes:false,fournisseurs:true,settings:false,import:true,remboursement:true,clients:true,export:true,supprime_vente:false },
  proprio:{ vente:true,panier:true,moncash:true,articles:true,backoffice:true,finance:true,employes:true,fournisseurs:true,settings:true,import:true,remboursement:true,clients:true,export:true,supprime_vente:true }
};
var CURRENT_PERMS = Object.assign({}, ROLE_PERMS.caissier);
var CURRENT_ROLE  = 'caissier';
function can(perm){ return CURRENT_PERMS[perm] === true; }

function getRoleLabel(role){
  return role==='proprio'||role==='owner'?'👑 Propriétaire Boutique'
    :role==='gerant'||role==='manager'?'👔 Gérant Boutique'
    :role==='vendeur'||role==='seller'?'🛍️ Vendeur Boutique':'🧾 Employé de Caisse';
}

function applyRoleRestrictions(role){
  if(!ROLE_PERMS[role]) role='caissier';
  CURRENT_ROLE  = role;
  CURRENT_PERMS = Object.assign({}, ROLE_PERMS[role]);
  var sbMap = {
    'dashboard':can('backoffice'),
    'vente':true,'recu':true,'tickets':true,
    'clients':can('clients'),'articles':can('articles'),
    'backoffice':can('backoffice'),'finance':can('finance'),'employes':can('employes'),
    'fournisseurs':can('fournisseurs'),'settings':can('settings'),
    'payment-methods':can('settings'),
    'monplan':can('settings'),'backup':can('settings'),
    'integration':can('articles'),'fonctionnalites':can('settings')
  };
  document.querySelectorAll('.sb-item').forEach(function(el){
    var oc = el.getAttribute('onclick')||'';
    var m  = oc.match(/nav\('([^']+)'/);
    if(!m) return;
    if(sbMap.hasOwnProperty(m[1])) el.style.display = sbMap[m[1]] ? '' : 'none';
  });
  var boBtn = document.getElementById('bo-btn');
  if(boBtn) boBtn.style.display = can('backoffice') ? '' : 'none';
  var clientAddBtn=document.getElementById('client-add-btn');
  if(clientAddBtn)clientAddBtn.style.display=can('articles')?'':'none';
  var rembBtn = document.getElementById('sb-rembours');
  if(rembBtn) rembBtn.style.display = can('remboursement') ? '' : 'none';
  updatePaymentMethodButtons();
  var pill = document.querySelector('.cashier-pill');
  if(pill) pill.textContent = (S.settings.cashier||'') + ' · ' + getRoleLabel(role);
  renderDashboard();
}

function quitterSession(){
  closeSb();
  if(CURRENT_MEMBERSHIP) startAttendanceLog(CURRENT_MEMBERSHIP.name,CURRENT_MEMBERSHIP.role,'out');
  clearAuthSession();
  localStorage.removeItem('konektem_membership');
  window.location.replace('index.html');
}

// ── ÉQUIPE ──
function callTeamAdmin(payload){
  if(!can('employes')||!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.role!=='owner'){
    return Promise.reject(new Error('Seul le propriétaire peut gérer l’équipe.'));
  }
  return appSupabaseFetch(SUPA_URL_APP+'/functions/v1/invite-team-member',{
    method:'POST',
    body:JSON.stringify(Object.assign({business_id:CURRENT_BIZ_ID},payload))
  }).then(function(response){
    return response.text().then(function(text){
      var data={};
      if(text){try{data=JSON.parse(text);}catch(error){data={error:text};}}
      if(response.status===404){
        throw new Error('Edge Function invite-team-member n’est pas déployée. La migration Supabase doit être appliquée puis la fonction déployée.');
      }
      if(!response.ok) throw new Error(data.error||data.message||'La demande de gestion d’équipe a échoué.');
      return data;
    });
  });
}
function fetchTeamMembers(){
  if(!can('employes')) return Promise.reject(new Error('Accès refusé.'));
  var url=SUPA_URL_APP+'/rest/v1/team_members?select=id,business_id,user_id,email,name,phone,role,active,created_at'
    +'&business_id=eq.'+encodeURIComponent(CURRENT_BIZ_ID)+'&order=created_at.asc';
  return appSupabaseFetch(url).then(function(response){
    if(!response.ok) throw new Error('Chargement de l’équipe impossible ('+response.status+').');
    return response.json();
  }).then(function(rows){TEAM_MEMBERS=Array.isArray(rows)?rows:[];return TEAM_MEMBERS;});
}
function renderEmpGrid(){
  var grid=document.getElementById('empGrid'); if(!grid)return;
  if(!can('employes')){grid.textContent='Accès réservé au propriétaire.';return;}
  grid.textContent='Chargement de l’équipe…';
  fetchTeamMembers().then(function(members){
    grid.replaceChildren();
    if(!members.length){grid.textContent='Aucun membre pour cette boutique.';return;}
    members.forEach(function(member){
      var card=document.createElement('div');
      card.className='emp-card'+(member.active?'':' inactive');
      var avatar=document.createElement('div');avatar.className='emp-avatar';avatar.textContent=(member.name||member.email||'?').charAt(0).toUpperCase();
      var name=document.createElement('div');name.className='emp-name';name.textContent=member.name;
      var email=document.createElement('div');email.className='emp-stats';email.textContent=member.email;
      var role=document.createElement('div');role.className='emp-role';role.textContent=getRoleLabel(member.role);
      var status=document.createElement('div');status.className='emp-stats';status.textContent=member.active?'Actif':'Désactivé';
      card.appendChild(avatar);card.appendChild(name);card.appendChild(email);card.appendChild(role);card.appendChild(status);
      if(member.role!=='owner'&&member.user_id!==AUTH_USER_ID){
        var actions=document.createElement('div');actions.className='emp-actions';
        var roleSelect=document.createElement('select');roleSelect.className='fsel';
        [['cashier','Caissier'],['seller','Vendeur'],['manager','Gérant']].forEach(function(option){
          var node=document.createElement('option');node.value=option[0];node.textContent=option[1];node.selected=member.role===option[0];roleSelect.appendChild(node);
        });
        roleSelect.onchange=function(){updateTeamMember(member.id,{role:roleSelect.value});};
        var statusButton=document.createElement('button');statusButton.className='abt';statusButton.textContent=member.active?'Désactiver':'Réactiver';
        statusButton.onclick=function(){updateTeamMember(member.id,{active:!member.active});};
        var resetButton=document.createElement('button');resetButton.className='abt';resetButton.textContent='Réinitialiser le mot de passe';
        resetButton.onclick=function(){sendMemberPasswordReset(member.email);};
        var deleteButton=document.createElement('button');deleteButton.className='abt del';deleteButton.textContent='Supprimer';
        deleteButton.onclick=function(){delEmp(member.id);};
        actions.appendChild(roleSelect);actions.appendChild(statusButton);actions.appendChild(resetButton);actions.appendChild(deleteButton);card.appendChild(actions);
      }
      grid.appendChild(card);
    });
  }).catch(function(error){grid.textContent=error.message;});
}
function openEmpMod(){
  if(!can('employes')){notif('Accès refusé.','err');return;}
  ['emp-name','emp-email','emp-tel'].forEach(function(id){var input=document.getElementById(id);if(input)input.value='';});
  document.getElementById('emp-role').value='cashier';
  document.getElementById('empMov').classList.add('show');
  setTimeout(function(){var input=document.getElementById('emp-name');if(input)input.focus();},150);
}
function saveEmp(){
  var name=document.getElementById('emp-name').value.trim();
  var email=document.getElementById('emp-email').value.trim().toLowerCase();
  var phone=document.getElementById('emp-tel').value.trim();
  var role=document.getElementById('emp-role').value;
  if(!name||!email||!isValidTeamEmail(email)){notif('Nom et adresse email valides obligatoires.','err');return;}
  var button=document.querySelector('#empMov .btn-g');
  if(button){button.disabled=true;button.textContent='⏳ Envoi en cours...';}
  callTeamAdmin({action:'invite',name:name,email:email,phone:phone||null,role:role})
    .then(function(){
      closeMov('empMov');
      notif('✅ Invitation envoyée à '+email+'. La personne recevra un lien pour choisir son mot de passe.','ok');
      renderEmpGrid();
    }).catch(function(error){notif('❌ '+error.message,'err');})
    .finally(function(){if(button){button.disabled=false;button.textContent='📧 Envoyer l’invitation';}});
}
function isValidTeamEmail(email){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);}
function updateTeamMember(id,changes){
  callTeamAdmin(Object.assign({action:'update',member_id:id},changes))
    .then(function(){notif('✅ Membre mis à jour.','ok');renderEmpGrid();})
    .catch(function(error){notif('❌ '+error.message,'err');renderEmpGrid();});
}
function sendMemberPasswordReset(email){
  if(!can('employes')||!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.role!=='owner'){
    notif('Seul le propriétaire peut réinitialiser un mot de passe.','err');return;
  }
  fetch(SUPA_URL_APP+'/auth/v1/recover?redirect_to='
    +encodeURIComponent(window.location.origin+'/index.html'),{
    method:'POST',
    headers:{'apikey':SUPA_KEY_APP,'Content-Type':'application/json'},
    body:JSON.stringify({email:email})
  }).then(function(response){
    if(!response.ok) throw new Error('Envoi de l’email de réinitialisation impossible.');
    notif('✅ Email de réinitialisation demandé.','ok');
  }).catch(function(error){notif('❌ '+error.message,'err');});
}
function delEmp(id){
  if(!can('employes')||!confirm('Supprimer ce membre de la boutique ?'))return;
  callTeamAdmin({action:'remove',member_id:id})
    .then(function(){notif('Membre retiré de la boutique.','ok');renderEmpGrid();})
    .catch(function(error){notif('❌ '+error.message,'err');});
}

// ── REMBOURSEMENT ──
function showRemboursement(){
  if(!can('remboursement')){notif('Accès refusé','err');return;}
  var old2=document.getElementById('rembMov'); if(old2)old2.remove();
  var mov=document.createElement('div'); mov.id='rembMov'; mov.className='mov show';
  var inner=document.createElement('div'); inner.className='modal'; inner.style.maxWidth='520px';
  var titleEl=document.createElement('h3'); titleEl.textContent='🔄 Remboursement'; inner.appendChild(titleEl);
  var subEl=document.createElement('div'); subEl.style.cssText='font-size:12px;color:var(--text3);margin-bottom:14px;'; subEl.textContent='Choisissez la vente à rembourser:'; inner.appendChild(subEl);
  var listDiv=document.createElement('div'); listDiv.style.cssText='max-height:340px;overflow-y:auto;';
  var recent=S.sales.slice(0,50).filter(function(s){return !s.rembourse&&!s.isRetour;});
  if(!recent.length){var empty=document.createElement('div');empty.style.cssText='text-align:center;padding:24px;color:var(--text3);';empty.textContent='Aucune vente disponible';listDiv.appendChild(empty);}
  else recent.forEach(function(s){
    var d=new Date(s.date).toLocaleDateString('fr-FR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
    var items=s.items.map(function(i){return i.name+' x'+i.qty;}).join(', ');
    var card=document.createElement('div');
    card.style.cssText='border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:8px;cursor:pointer;';
    card.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><div style="font-size:13px;font-weight:700;">Vente #'+s.num+' — '+d+'</div><div style="font-size:14px;font-weight:800;color:var(--accent);">'+fmt(s.total)+'</div></div><div style="font-size:11px;color:var(--text3);">'+items.slice(0,60)+'</div>'+(s.clientNom?'<div style="font-size:11px;color:var(--text2);margin-top:2px;">👤 '+s.clientNom+'</div>':'');
    (function(sid){card.onclick=function(){confirmRemboursement(sid);};})(s.id);
    listDiv.appendChild(card);
  });
  inner.appendChild(listDiv);
  var footer=document.createElement('div'); footer.className='mfooter';
  var closeBtn=document.createElement('button'); closeBtn.className='btn-cancel'; closeBtn.textContent='Fermer'; closeBtn.onclick=function(){mov.remove();};
  footer.appendChild(closeBtn); inner.appendChild(footer); mov.appendChild(inner); document.body.appendChild(mov);
}

function confirmRemboursement(saleId){
  if(!can('remboursement')){notif('Accès refusé','err');return;}
  var s=S.sales.find(function(x){return x.id===saleId;}); if(!s){notif('Vente non trouvée','err');return;}
  var raison=prompt('Motif du remboursement (optionnel):',''); if(raison===null)return;
  applyRefund(s,raison);
}
function applyRefund(sale,reason){
  if(!can('remboursement')){notif('Accès refusé','err');return;}
  if(!navigator.onLine){notif('Connexion Internet requise pour rembourser.','err');return;}
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/rpc/refund_sale',{
    method:'POST',body:JSON.stringify({p_sale_id:sale.id,p_reason:reason||null})
  }).then(function(response){
    if(!response.ok)throw new Error('Remboursement refusé ('+response.status+').');
    sale.rembourse=true;sale.rembourseDate=new Date().toISOString();
    sale.rembourseRaison=reason||'';sale.rembourseBy=CURRENT_MEMBERSHIP.name;
    save();renderProds();renderRecu();
    var modal=document.getElementById('rembMov');if(modal)modal.remove();
    var retour=document.getElementById('retourMov');if(retour)retour.remove();
    sendOwnerPush('refund','refund:'+sale.id,{saleNo:sale.num,amount:sale.total});
    notif('✅ Remboursement #'+sale.num+' — '+fmt(sale.total)+' — Stock rétabli','ok');
    showRecuRemboursement(sale);
    pullFromCloud();
  }).catch(function(error){notif('❌ '+error.message,'err');});
}

function showRecuRemboursement(s){
  var d=new Date().toLocaleDateString('fr-FR')+' '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  var items=s.items.map(function(i){return '<div class="r-row"><span>'+i.name+' ×'+i.qty+'</span><span>-'+fmt(i.price*i.qty)+'</span></div>';}).join('');
  var h='<div class="receipt"><div class="r-logo">'+(S.settings.bizname||'Konektem')+'</div><div class="r-sub" style="color:#ef4444;font-weight:800;">🔄 REMBOURSEMENT</div><div class="r-sub">'+d+' · Vente #'+s.num+'</div>'+(s.clientNom?'<div class="r-sub">Client: '+s.clientNom+'</div>':'')+'<div class="r-div"></div>'+items+'<div class="r-div"></div><div class="r-row r-tot" style="color:#ef4444;"><span>REMBOURSÉ</span><span>'+fmt(s.total)+'</span></div>'+(s.rembourseRaison?'<div class="r-sub">Motif: '+s.rembourseRaison+'</div>':'')+'<div class="r-sub">Par: '+(s.rembourseBy||'')+'</div></div>';
  var recEl=document.getElementById('recContent'); if(recEl)recEl.innerHTML=h;
  document.getElementById('recMov').classList.add('show');
}

// ── PARAMÈTRES / SÉCURITÉ ──
function changeAccountPassword(){
  var password=document.getElementById('account-new-password');
  var confirmation=document.getElementById('account-confirm-password');
  var next=password?password.value:'';
  if(!next||next.length<8){notif('Le mot de passe doit contenir au moins 8 caractères.','err');return;}
  if(!confirmation||next!==confirmation.value){notif('Les mots de passe ne correspondent pas.','err');return;}
  appSupabaseFetch(SUPA_URL_APP+'/auth/v1/user',{
    method:'PUT',
    body:JSON.stringify({password:next})
  }).then(function(response){
    if(!response.ok) return response.json().then(function(data){throw new Error(data.message||data.msg||'Modification du mot de passe impossible.');});
    password.value='';
    confirmation.value='';
    notif('✅ Mot de passe modifié.','ok');
  }).catch(function(error){notif('❌ '+error.message,'err');});
}

// ── FOURNISSEURS (manke) ──
function openAchatModal(fournId){
  if(!can('fournisseurs')){notif('Accès refusé.','err');return;}
  var old=document.getElementById('achat-mov'); if(old)old.remove();
  var fourn=(S.fournisseurs||[]).find(function(f){return f.id===fournId;})||{nom:'?'};
  var mov=document.createElement('div'); mov.id='achat-mov'; mov.className='mov show';
  var inner=document.createElement('div'); inner.className='modal';
  var prodsOpts=S.products.map(function(p){return '<option value="'+p.id+'">'+p.name+' (stock: '+p.stock+')</option>';}).join('');
  inner.innerHTML='<h3>Achat — '+fourn.nom+'</h3>'
    +'<div class="fg"><label class="flbl">Article</label><select class="fsel" id="ac-prod">'+prodsOpts+'</select></div>'
    +'<div class="f2"><div class="fg"><label class="flbl">Quantité</label><input class="finp" type="number" id="ac-qty" value="1" min="1"></div>'
    +'<div class="fg"><label class="flbl">Prix coût</label><input class="finp" type="number" id="ac-prix" placeholder="0"></div></div>'
    +'<div class="fg"><label class="flbl">Note</label><input class="finp" id="ac-note" placeholder="Réf. facture..."></div>'
    +'<div class="mfooter" id="achat-footer"></div>';
  mov.appendChild(inner); document.body.appendChild(mov);
  var bA=document.createElement('button'); bA.className='btn-cancel'; bA.textContent='Annuler'; bA.onclick=function(){mov.remove();};
  var bS=document.createElement('button'); bS.className='btn-g'; bS.textContent='Enregistrer';
  (function(fid){bS.onclick=function(){saveAchat(fid);};})(fournId);
  document.getElementById('achat-footer').appendChild(bA);
  document.getElementById('achat-footer').appendChild(bS);
  mov.addEventListener('click',function(e){if(e.target===mov)mov.remove();});
}

function saveAchat(fournId){
  if(!can('fournisseurs')){notif('Accès refusé.','err');return;}
  var prodId=document.getElementById('ac-prod').value;
  var qty=parseInt(document.getElementById('ac-qty').value)||0;
  var prix=parseFloat(document.getElementById('ac-prix').value)||0;
  var note=document.getElementById('ac-note').value;
  if(qty<=0){notif('Quantité invalide','err');return;}
  var prod=S.products.find(function(p){return p.id===prodId;});
  if(prod&&prod.stock!==999)prod.stock+=qty;
  if(prod&&prix>0)prod.cost=prix;
  if(!S.achats)S.achats=[];
  S.achats.unshift({id:uid(),date:new Date().toISOString(),fournisseurId:fournId,produitId:prodId,produitNom:prod?prod.name:'?',qty:qty,prixUnit:prix,total:prix*qty,note:note});
  save();
  document.getElementById('achat-mov').remove();
  notif('✅ Achat enregistré — Stock +'+qty,'ok');
  renderInv();
  syncProductsToCloud();
}

// ── SYNC CLOUD MANUEL ──
function forcePullCloud(){ if(!requireAuthSession())return;pullFromCloud(); notif('🔄 Synchronisation en cours...','inf'); }
function manualCloudSync(){ if(!can('articles')){notif('Accès refusé.','err');return;}syncProductsToCloud(); notif('☁️ Sync cloud lancé','ok'); }

// ── INIT FINAL ──
// Démare app si onboarding deja fini
(function initCheck(){
  load();
  applyLanguage();
  if(AUTH_ACCESS_TOKEN && AUTH_USER_ID){
    bootstrapMembership().then(function(member){
      if(member){
        startApp();
      }else{
        var onboarding=document.getElementById('screen-ob');
        if(onboarding) onboarding.classList.remove('hidden');
      }
    }).catch(function(error){
      console.error('[Auth] Membership bootstrap failed:',error.message);
      var cached=readCachedMembership();
      if(cached&&!navigator.onLine){
        applyMembership(cached,true);
        startApp();
      }else{
        alert('Impossible de vérifier les accès de votre compte. Vérifiez votre connexion et réessayez.');
        window.location.replace('index.html');
      }
    });
    return;
  }
  window.location.replace('index.html');
})();



// ═══════════════════════════════════════════════════════════
// FONKSYON ESANSYÈL 2 — TOUT SA KI TOUJOU MANKE
// ═══════════════════════════════════════════════════════════

// ── UI UTILS ──
function closeMov(id){
  var el=document.getElementById(id); if(!el) return;
  el.classList.remove('show');
  el.style.display='none';
}
function togSet(el,key){ if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}el.classList.toggle('on'); S.settings[key]=el.classList.contains('on');saveSet(); }
function mtab(btn,panel){ document.querySelectorAll('.mtab').forEach(function(b){b.classList.remove('on');}); document.querySelectorAll('.mtp').forEach(function(p){p.classList.remove('on');}); btn.classList.add('on'); document.getElementById(panel).classList.add('on'); }
function boTab(btn,panel){ document.querySelectorAll('.bo-tab').forEach(function(b){b.classList.remove('on');}); document.querySelectorAll('.bo-panel').forEach(function(p){p.classList.remove('on');}); btn.classList.add('on'); document.getElementById(panel).classList.add('on'); }

// ── DARK MODE ──
function toggleDarkMode(){ var isDark=document.body.classList.toggle('dark-mode'); S.settings.darkMode=isDark; save(); var btn=document.getElementById('dark-mode-btn'); if(btn)btn.textContent=isDark?'☀️':'🌙'; notif(isDark?'🌙 Mode sombre activé':'☀️ Mode clair activé'); }
function initDarkMode(){ if(S.settings.darkMode) document.body.classList.add('dark-mode'); var btn=document.getElementById('dark-mode-btn'); if(btn)btn.textContent=S.settings.darkMode?'☀️':'🌙'; }

// ── PWA ──
var deferredInstallPrompt=null;
window.addEventListener('beforeinstallprompt',function(e){ e.preventDefault(); deferredInstallPrompt=e; var btn=document.getElementById('install-app-btn'); if(btn)btn.style.display='inline-flex'; });
function installApp(){ if(!deferredInstallPrompt)return; deferredInstallPrompt.prompt(); deferredInstallPrompt.userChoice.then(function(c){ if(c.outcome==='accepted'){notif('✅ Konektem ap enstale!','ok'); var btn=document.getElementById('install-app-btn'); if(btn)btn.style.display='none';} deferredInstallPrompt=null; }); }

// ── MOBILE NAV + CART SHEET ──
function mobileNav(view,el){ document.querySelectorAll('.bn-item').forEach(function(b){b.classList.remove('on');}); if(el)el.classList.add('on'); showView(view); }
function openCartSheet(){ renderCartSheet(); document.getElementById('cartSheet').classList.add('open'); document.getElementById('sheet-ov').style.display='block'; document.body.style.overflow='hidden'; }
function closeCartSheet(){ document.getElementById('cartSheet').classList.remove('open'); document.getElementById('sheet-ov').style.display='none'; document.body.style.overflow=''; }
function renderCartSheet(){
  var ci=document.getElementById('cs-items');
  if(!S.cart.length){ci.innerHTML='<div style="text-align:center;padding:30px;color:var(--text3)"><div style="font-size:36px;margin-bottom:8px">🧺</div><div>Panier vide</div></div>';document.getElementById('cs-st').textContent=fmt(0);document.getElementById('cs-tot').textContent=fmt(0);return;}
  ci.innerHTML=S.cart.map(function(it){var th=it.img?'<img src="'+it.img+'" style="width:100%;height:100%;object-fit:cover">':getEmoji(it.category,S.settings.sector);return '<div class="oitem" style="padding:10px 16px"><div class="oi-img">'+th+'</div><div class="oi-info"><div class="oi-name">'+it.name+'</div><div class="oi-price">'+fmt(it.price)+'</div></div><div class="oi-ctrl"><button class="qb" onclick="chgQty(\''+it.id+'\',-1);renderCartSheet()">−</button><span class="qv">'+it.qty+'</span><button class="qb" onclick="chgQty(\''+it.id+'\',1);renderCartSheet()">+</button></div><div class="oi-sub">'+fmt(it.price*it.qty)+'</div><span class="oi-del" onclick="removeCart(\''+it.id+'\');renderCartSheet()">✕</span></div>';}).join('');
  var sub=S.cart.reduce(function(a,x){return a+x.price*x.qty;},0);
  document.getElementById('cs-st').textContent=fmt(sub);
  document.getElementById('cs-tot').textContent=fmt(sub);
}
var origRC=renderCart;
renderCart=function(){ origRC(); var tot=S.cart.reduce(function(a,x){return a+x.qty;},0); var badge=document.getElementById('bn-badge'); if(badge){badge.textContent=tot;badge.style.display=tot?'block':'none';} };

// ── TICKETS ──
function newTicket(){ var t={id:uid(),num:S.tickets.length+1,name:'',items:S.cart.slice(),date:new Date().toISOString()}; S.tickets.push(t); if(S.cart.length){S.cart=[];renderCart();notif('📋 Commande sauvée comme ticket','ok');}else notif('📋 Nouveau ticket créé'); save();renderTickets(); }

// ── CLIENTS ──
function renderClients(){
  var q=(document.getElementById('clientQ')?document.getElementById('clientQ').value:'').toLowerCase();
  var body=document.getElementById('clientBody');
  var list=(S.clients||[]).filter(function(c){return !q||c.name.toLowerCase().indexOf(q)>-1;});
  if(!list.length){body.innerHTML='<tr><td colspan="5" style="text-align:center;color:var(--text3);padding:20px">Aucun client</td></tr>';return;}
  body.innerHTML='';
  list.forEach(function(cl){
    var init=cl.name.charAt(0).toUpperCase();
    var tot=S.sales.filter(function(s){return s.clientId===cl.id;}).reduce(function(a,s){return a+s.total;},0);
    var tr=document.createElement('tr');
    tr.innerHTML='<td><div style="display:flex;align-items:center;gap:7px"><div class="cav">'+init+'</div><strong>'+cl.name+'</strong></div></td><td>'+(cl.tel||'-')+'</td><td>'+(cl.addr||'-')+'</td><td>'+(tot?fmt(tot):'-')+'</td><td></td>';
    var actTd=tr.querySelector('td:last-child');
    if(can('articles')){
      var btnE=document.createElement('button'); btnE.className='abt'; btnE.textContent='✏️';
      (function(id){btnE.onclick=function(){openClientMod(id);};})(cl.id);
      var btnD=document.createElement('button'); btnD.className='abt del'; btnD.textContent='🗑️';
      (function(id){btnD.onclick=function(){delClient(id);};})(cl.id);
      actTd.appendChild(btnE); actTd.appendChild(btnD);
    }
    body.appendChild(tr);
  });
}
function openClientMod(id){
  if(!can('articles')){notif('Accès refusé.','err');return;}
  S.editClient=id||null;
  if(id){var cl=S.clients.find(function(x){return x.id===id;});document.getElementById('clientMTitle').textContent='Modifier Client';document.getElementById('cl-n').value=cl.name||'';document.getElementById('cl-t').value=cl.tel||'';document.getElementById('cl-a').value=cl.addr||'';document.getElementById('cl-no').value=cl.note||'';}
  else{document.getElementById('clientMTitle').textContent='Nouveau Client';['cl-n','cl-t','cl-a','cl-no'].forEach(function(x){document.getElementById(x).value='';});}
  document.getElementById('clientMov').classList.add('show');
}
function saveClient(){
  if(!can('articles')){notif('Accès refusé.','err');return;}
  var name=document.getElementById('cl-n').value.trim();
  if(!name){notif('Nom obligatoire!','err');return;}
  var data={name:name,tel:document.getElementById('cl-t').value,
    addr:document.getElementById('cl-a').value,note:document.getElementById('cl-no').value};
  var client;
  if(S.editClient){
    client=S.clients.find(function(item){return item.id===S.editClient;});
    if(!client){notif('Client introuvable.','err');return;}
    Object.assign(client,data);
  }else{
    client=Object.assign({id:uid()},data);
    S.clients.push(client);
  }
  client.syncPending=true;
  save();renderClients();closeMov('clientMov');
  syncCustomerToCloud(client).then(function(){notif('✅ Client enregistré!','ok');})
    .catch(function(error){notif('Client conservé localement; synchronisation en attente. '+error.message,'err');});
}
function delClient(id){
  if(!can('articles')){notif('Accès refusé.','err');return;}
  if(!confirm('Supprimer?'))return;
  var client=S.clients.find(function(item){return item.id===id;});
  if(!client)return;
  var removeLocal=function(){S.clients=S.clients.filter(function(item){return item.id!==id;});save();renderClients();};
  if(!client.cloudId){removeLocal();return;}
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/customers?id=eq.'+encodeURIComponent(client.cloudId)
    +'&business_id=eq.'+encodeURIComponent(CURRENT_BIZ_ID),{method:'DELETE'})
    .then(function(response){if(!response.ok)throw new Error('Suppression refusée ('+response.status+').');removeLocal();})
    .catch(function(error){notif('❌ '+error.message,'err');});
}

// ── SETTINGS ──
function saveSet(){
  if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}
  S.settings.bizname=document.getElementById('s-biz').value;
  S.settings.currency=document.getElementById('s-cur').value;
  S.settings.tax=parseFloat(document.getElementById('s-tax').value)||0;
  S.settings.receiptmsg=document.getElementById('s-msg').value;
  updateTopbar();save();calcTot();
  var cloudSettings={language:S.settings.language,currency:S.settings.currency,tax:S.settings.tax,
    receiptmsg:S.settings.receiptmsg,showReceipt:S.settings.showReceipt,taxEnabled:S.settings.taxEnabled,
    soundEnabled:S.settings.soundEnabled,autoPrint:S.settings.autoPrint,sector:S.settings.sector,
    minNetMargin:S.settings.minNetMargin,maxOwnerWithdrawalPct:S.settings.maxOwnerWithdrawalPct};
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_businesses?id=eq.'
    +encodeURIComponent(CURRENT_BIZ_ID),{
      method:'PATCH',headers:{'Prefer':'return=minimal'},
      body:JSON.stringify({bizname:S.settings.bizname,currency:S.settings.currency,
        settings_json:cloudSettings,updated_by:AUTH_USER_ID,updated_at:new Date().toISOString()})
    }).then(function(response){
      if(!response.ok)throw new Error('Mise à jour des paramètres refusée ('+response.status+').');
      notif('✅ Paramètres sauvegardés','ok');
    }).catch(function(error){notif('❌ Paramètres enregistrés localement; synchronisation refusée: '+error.message,'err');});
}
function addCat(){ if(!can('articles')){notif('Accès refusé.','err');return;}var v=document.getElementById('newCat').value.trim();if(!v)return;if(S.categories.indexOf(v)>-1){notif('Déjà existante','err');return;}S.categories.push(v);document.getElementById('newCat').value='';save();renderCatList();renderCatBar();notif('✅ Catégorie ajoutée','ok');}
function renderCatList(){ document.getElementById('catList').innerHTML=S.categories.map(function(c){return '<div style="display:inline-flex;align-items:center;gap:4px;background:var(--accent-l);border:1px solid var(--accent-m);border-radius:20px;padding:3px 11px;font-size:12px;font-weight:700;color:var(--accent-d)">'+c+'<span style="cursor:pointer;margin-left:3px;color:var(--text3)" onclick="delCat(\''+c+'\')">✕</span></div>';}).join(''); }
function delCat(cat){ if(!can('articles')){notif('Accès refusé.','err');return;}if(S.products.some(function(p){return p.category===cat;})){notif('Catégorie utilisée!','err');return;}S.categories=S.categories.filter(function(x){return x!==cat;});save();renderCatList();renderCatBar(); }
function resetData(){ if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}if(!confirm('Effacer TOUTES les données?'))return;localStorage.removeItem(businessCacheKey(AUTH_USER_ID,CURRENT_BIZ_ID));location.reload(); }
function pushApplicationKey(value){
  var padding='='.repeat((4-value.length%4)%4);
  var base64=(value+padding).replace(/-/g,'+').replace(/_/g,'/');
  var raw=atob(base64), output=new Uint8Array(raw.length);
  for(var i=0;i<raw.length;i++) output[i]=raw.charCodeAt(i);
  return output;
}

function pushSubscriptionMatchesKey(subscription, publicKey){
  var expected=pushApplicationKey(publicKey);
  var applicationServerKey=subscription.options&&subscription.options.applicationServerKey;
  if(applicationServerKey){
    var actual=new Uint8Array(applicationServerKey);
    return actual.length===expected.length&&actual.every(function(byte,index){return byte===expected[index];});
  }
  try{return localStorage.getItem('konektem_push_application_key')===publicKey;}catch(error){return false;}
}

function rememberPushApplicationKey(publicKey){
  try{localStorage.setItem('konektem_push_application_key',publicKey);}catch(error){}
}

function updatePushNotificationUI(enabled, message){
  var button=document.getElementById('push-notification-btn');
  var status=document.getElementById('push-notification-status');
  var roleButton=document.getElementById('role-push-btn');
  if(button)button.textContent=enabled?'Dezaktive':'Aktive';
  if(status)status.textContent=message;
  if(roleButton){
    var label=roleButton.querySelector('span:last-child');
    if(label)label.textContent=enabled?'Dezaktive notifikasyon':'Aktive notifikasyon';
  }
}

function refreshPushNotificationStatus(){
  if(!CURRENT_MEMBERSHIP||!('serviceWorker' in navigator)||!('PushManager' in window)) return;
  navigator.serviceWorker.register('/sw.js').then(function(){
    return navigator.serviceWorker.ready;
  }).then(function(registration){
    return registration.pushManager.getSubscription();
  }).then(function(subscription){
    if(!subscription){
      updatePushNotificationUI(false,'Aktive push pou resevwa alèt selon wòl ou.');
      maybePromptPushActivation();
      return null;
    }
    return pushApiRequest('subscription-status','POST',{
      businessId:CURRENT_BIZ_ID,endpoint:subscription.endpoint
    });
  }).then(function(status){
    if(!status)return;
    if(status.subscribed){
      updatePushNotificationUI(true,CURRENT_MEMBERSHIP.role==='owner'
        ?'Alèt push aktive pou aktivite ekip la sou aparèy sa a.'
        :'Alèt push aktive pou mesaj administratè yo vize sou wòl ou.');
    }else{
      updatePushNotificationUI(false,'Aktive push pou resevwa alèt selon wòl ou.');
      maybePromptPushActivation();
    }
  }).catch(function(error){console.warn('[Push] Could not inspect subscription:',error.message);});
}

function maybePromptPushActivation(){
  if(!CURRENT_MEMBERSHIP||!AUTH_USER_ID||!('Notification' in window)
    ||Notification.permission==='denied'||document.getElementById('push-optin-prompt'))return;
  var dismissedAt=0;
  try{dismissedAt=Number(localStorage.getItem('konektem_push_prompt_'+AUTH_USER_ID)||0);}catch(error){}
  if(dismissedAt&&Date.now()-dismissedAt<30*86400000)return;
  var messages={
    owner:'Aktive notifikasyon pou w resevwa alèt sou prezans ak aktivite ekip biznis ou a.',
    manager:'Aktive notifikasyon pou resevwa anons administratè yo voye bay wòl manadjè.',
    cashier:'Aktive notifikasyon pou resevwa anons administratè yo voye bay wòl kesye.',
    seller:'Aktive notifikasyon pou resevwa anons administratè yo voye bay wòl vandè.'
  };
  var overlay=document.createElement('div');
  overlay.id='push-optin-prompt';
  overlay.style.cssText='position:fixed;inset:0;z-index:3000;background:rgba(5,15,24,.72);display:flex;align-items:center;justify-content:center;padding:18px;';
  overlay.innerHTML='<div style="width:min(420px,100%);background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:16px;padding:22px;box-shadow:0 20px 70px rgba(0,0,0,.35);">'
    +'<div style="font-size:20px;font-weight:800;margin-bottom:8px;">🔔 Aktive notifikasyon yo</div>'
    +'<p style="font-size:14px;line-height:1.55;color:var(--text2);margin:0 0 18px;">'
    +(messages[CURRENT_MEMBERSHIP.role]||'Aktive notifikasyon pou resevwa mesaj ki konsène wòl ou.')
    +' Navigatè a ap mande pèmisyon w.</p>'
    +'<div style="display:flex;gap:9px;justify-content:flex-end;flex-wrap:wrap;">'
    +'<button type="button" id="push-optin-later" class="btn-o" style="padding:9px 13px;">Pita</button>'
    +'<button type="button" id="push-optin-enable" class="btn-g" style="padding:9px 13px;">Aktive</button>'
    +'</div></div>';
  document.body.appendChild(overlay);
  function closePrompt(dismiss){
    if(dismiss){
      try{localStorage.setItem('konektem_push_prompt_'+AUTH_USER_ID,String(Date.now()));}catch(error){}
    }
    overlay.remove();
  }
  document.getElementById('push-optin-later').addEventListener('click',function(){closePrompt(true);});
  document.getElementById('push-optin-enable').addEventListener('click',function(){
    closePrompt(false);
    requestNotifPermission();
  });
}

function pushApiRequest(action,method,data){
  return ensureAuthSession().then(function(){
    return fetch('/.netlify/functions/push-notifications?action='+encodeURIComponent(action),{
      method:method,
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+AUTH_ACCESS_TOKEN},
      body:data==null?undefined:JSON.stringify(data)
    });
  }).then(function(response){
    return response.json().then(function(result){
      if(!response.ok)throw new Error(result.error||'Demann push la pa mache.');
      return result;
    });
  });
}

async function requestNotifPermission(){
  if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window)){
    notif('Navigatè sa a pa sipòte push web.','err');
    return;
  }
  if(!CURRENT_MEMBERSHIP){
    notif('Konekte nan yon kont aktif pou aktive notifikasyon yo.','err');
    return;
  }
  if(!window.isSecureContext){
    notif('Push bezwen HTTPS oswa localhost.','err');
    return;
  }
  try{
    var permission=Notification.permission;
    if(permission!=='granted')permission=await Notification.requestPermission();
    if(permission!=='granted'){
      updatePushNotificationUI(false,'Pèmisyon navigatè a pa aktive. Pèmèt notifikasyon nan paramèt navigatè a.');
      notif('Pèmèt notifikasyon nan navigatè a pou kontinye.','err');
      return;
    }
    var registration=await navigator.serviceWorker.ready;
    var existing=await registration.pushManager.getSubscription();
    var config=await pushApiRequest('config','GET');
    if(existing&&!pushSubscriptionMatchesKey(existing,config.publicKey)){
      await pushApiRequest('unsubscribe','POST',{businessId:CURRENT_BIZ_ID,endpoint:existing.endpoint});
      if(config.platformAdmin){
        await pushApiRequest('unsubscribe','POST',{businessId:'__platform__',endpoint:existing.endpoint});
      }
      await existing.unsubscribe();
      existing=null;
    }
    if(existing){
      var currentStatus=await pushApiRequest('subscription-status','POST',{
        businessId:CURRENT_BIZ_ID,endpoint:existing.endpoint
      });
      if(!currentStatus.subscribed){
        await pushApiRequest('subscribe','POST',{
          businessId:CURRENT_BIZ_ID,subscription:existing.toJSON()
        });
        if(config.platformAdmin){
          await pushApiRequest('subscribe','POST',{
            businessId:'__platform__',subscription:existing.toJSON()
          });
        }
        rememberPushApplicationKey(config.publicKey);
        try{localStorage.setItem('konektem_push_prompt_'+AUTH_USER_ID,String(Date.now()));}catch(error){}
        updatePushNotificationUI(true,CURRENT_MEMBERSHIP.role==='owner'
          ?'Alèt push aktive pou aktivite ekip la sou aparèy sa a.'
          :'Alèt push aktive pou mesaj administratè yo vize sou wòl ou.');
        notif('✅ Alèt push aktive sou aparèy sa a.','ok');
        return;
      }
      await pushApiRequest('unsubscribe','POST',{businessId:CURRENT_BIZ_ID,endpoint:existing.endpoint});
      if(config.platformAdmin)
        await pushApiRequest('unsubscribe','POST',{businessId:'__platform__',endpoint:existing.endpoint});
      updatePushNotificationUI(false,'Notifikasyon yo dezaktive sou aparèy sa a.');
      notif('Alèt push dezaktive.','ok');
      return;
    }
    var subscription=await registration.pushManager.subscribe({
      userVisibleOnly:true,
      applicationServerKey:pushApplicationKey(config.publicKey)
    });
    var subscriptionData=subscription.toJSON();
    await pushApiRequest('subscribe','POST',{
      businessId:CURRENT_BIZ_ID,subscription:subscriptionData
    });
    if(config.platformAdmin){
      await pushApiRequest('subscribe','POST',{
        businessId:'__platform__',subscription:subscriptionData
      });
    }
    rememberPushApplicationKey(config.publicKey);
    try{localStorage.setItem('konektem_push_prompt_'+AUTH_USER_ID,String(Date.now()));}catch(error){}
    updatePushNotificationUI(true,CURRENT_MEMBERSHIP.role==='owner'
      ?'Alèt push aktive pou aktivite ekip la sou aparèy sa a.'
      :'Alèt push aktive pou mesaj administratè yo vize sou wòl ou.');
    notif('✅ Alèt push aktive sou aparèy sa a.','ok');
  }catch(error){
    console.error('[Push] Permission flow failed:',error.message);
    notif(error.message||'Pa t kapab aktive push.','err');
  }
}

function sendOwnerPush(type,eventId,details){
  var ownerFinanceEvent=CURRENT_MEMBERSHIP&&CURRENT_MEMBERSHIP.role==='owner'
    && ['expense','payroll','withdrawal'].includes(type);
  if(!navigator.onLine||!CURRENT_MEMBERSHIP
    || (CURRENT_MEMBERSHIP.role==='owner'&&!ownerFinanceEvent)) return Promise.resolve(false);
  var authToken=AUTH_ACCESS_TOKEN;
  return ensureAuthSession().then(function(){
    return fetch('/.netlify/functions/push-notifications?action=event',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+(AUTH_ACCESS_TOKEN||authToken)},
      keepalive:true,
      body:JSON.stringify({
        businessId:CURRENT_BIZ_ID,
        eventId:String(eventId),
        type:type,
        details:details||{}
      })
    });
  }).then(function(response){
    if(!response.ok) return response.text().then(function(text){throw new Error(text||'Push request refused.');});
    return true;
  }).catch(function(error){
    console.warn('[Push] Owner alert failed:',error.message);
    return false;
  });
}

// ── REÇU ──
function recuFromSale(){ if(S.viewSale){closeMov('saleMov');showRecu(S.viewSale);} }

// ── BACK OFFICE ──
function renderBoV(){
  var per=document.getElementById('bo-per')?document.getElementById('bo-per').value:'all';
  var paymentFilter=document.getElementById('bo-payment-filter')?document.getElementById('bo-payment-filter').value:'all';
  var now=new Date();
  var periodSales=S.sales.filter(function(s){ var d=new Date(s.date); if(per==='today')return d.toDateString()===now.toDateString(); if(per==='week'){var w=new Date(now);w.setDate(now.getDate()-7);return d>=w;} if(per==='month'){var m=new Date(now);m.setDate(now.getDate()-30);return d>=m;} return true; });
  var totals={cash:0,moncash:0,natcash:0};
  periodSales.forEach(function(s){var kind=salePaymentMethod(s);if(Object.prototype.hasOwnProperty.call(totals,kind))totals[kind]+=Number(s.total)||0;});
  var totalEl=document.getElementById('bo-payment-totals');
  if(totalEl)totalEl.innerHTML=[['cash',paymentText('cash')],['moncash','MonCash'],['natcash','NatCash']].map(function(entry){return '<div style="border:1px solid var(--border);border-radius:6px;padding:7px 10px;font-size:12px;background:var(--surface)"><strong>'+entry[1]+'</strong>: '+fmt(totals[entry[0]])+'</div>';}).join('');
  var list=periodSales.filter(function(s){return paymentFilter==='all'||salePaymentMethod(s)===paymentFilter;});
  var mc={'Espèces':'bdg-cash','Carte':'bdg-card','MonCash':'bdg-mc','NatCash':'bdg-nc','Crédit':'bdg-cred'};
  var body=document.getElementById('boVB');
  if(!list.length){body.innerHTML='<tr><td colspan="8" style="text-align:center;color:var(--text3);padding:20px">Aucune vente</td></tr>';return;}
  body.innerHTML=list.map(function(s){var d=new Date(s.date);var ds=d.toLocaleDateString('fr-FR')+' '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});return '<tr><td><strong>#'+s.num+'</strong></td><td>'+ds+'</td><td>'+s.items.map(function(i){return i.name+' ×'+i.qty;}).join(', ')+'</td><td><span class="bdg '+(mc[s.method]||'')+'">'+salePaymentLabel(s)+'</span></td><td>'+(s.discount?fmt(s.discount):'-')+'</td><td>'+(s.rendu>0?fmt(s.rendu):'-')+'</td><td><strong>'+fmt(s.total)+'</strong></td><td>'+(s.cashier||'')+'</td></tr>';}).join('');
}
function renderBoS(){
  var f=document.getElementById('bo-stf')?document.getElementById('bo-stf').value:'all';
  var list=S.products.filter(function(p){if(f==='low')return p.stock>0&&p.stock<=(p.lowStock||5);if(f==='out')return p.stock===0;return true;});
  var body=document.getElementById('boSB');
  if(!list.length){body.innerHTML='<tr><td colspan="7" style="text-align:center;color:var(--text3);padding:20px">Aucun article</td></tr>';return;}
  body.innerHTML=list.map(function(p){var st=p.stock===0?'<span class="bdg bdg-out">Épuisé</span>':(p.stock<=(p.lowStock||5)?'<span class="bdg bdg-low">Bas</span>':'<span class="bdg bdg-ok">OK</span>');return '<tr><td>'+getEmoji(p.category,S.settings.sector)+' <strong>'+p.name+'</strong></td><td>'+p.category+'</td><td><strong>'+p.stock+'</strong></td><td>'+(p.cost?fmt(p.cost):'-')+'</td><td>'+fmt(p.price)+'</td><td>'+(p.cost&&p.stock?fmt(p.stock*p.cost):'-')+'</td><td>'+st+'</td></tr>';}).join('');
}

// ── EXPORT ──
function dateStr(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function dlFile(content,filename,mime){var blob=new Blob([content],{type:mime});var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();URL.revokeObjectURL(a.href);}
function exportSalesCSV(){if(!can('export')){notif('Accès refusé.','err');return;}var cur=S.settings.currency||'HTG';var rows=[['#','Date','Articles','Methode','Remise','Rendu','Total','Caissier']];S.sales.forEach(function(s){var d=new Date(s.date);rows.push([s.num,d.toLocaleDateString('fr-FR'),s.items.map(function(i){return i.name+'(x'+i.qty+')';}).join('|'),salePaymentLabel(s),(s.discount||0).toFixed(0),(s.rendu||0).toFixed(0),s.total.toFixed(0),s.cashier||'']);});var csv='\uFEFF'+rows.map(function(r){return r.map(function(v){return '"'+(v+'').replace(/"/g,'""')+'"';}).join(',');}).join('\n');dlFile(csv,'ventes-'+dateStr()+'.csv','text/csv;charset=utf-8');notif('✅ CSV exporté','ok');}
function exportInventoryCSV(){var rows=[['Nom','Categorie','Prix','Cout','Stock','Statut']];S.products.forEach(function(p){rows.push([p.name,p.category,p.price,p.cost||0,p.stock===999?'Illimite':p.stock,p.stock===0?'Epuise':p.stock<=(p.lowStock||5)?'Bas':'OK']);});var csv='\uFEFF'+rows.map(function(r){return r.map(function(v){return '"'+(v+'').replace(/"/g,'""')+'"';}).join(',');}).join('\n');dlFile(csv,'inventaire-'+dateStr()+'.csv','text/csv;charset=utf-8');notif('✅ CSV inventaire exporté','ok');}
function exportSalesPDF(){if(!can('export')){notif('Accès refusé.','err');return;}var biz=S.settings.bizname||'Konektem';var total=S.sales.reduce(function(a,s){return a+s.total;},0);var html='<!DOCTYPE html><html><head><meta charset="UTF-8"><style>body{font-family:Arial,sans-serif;font-size:12px;margin:20px;}table{width:100%;border-collapse:collapse;}th{background:#16a34a;color:#fff;padding:7px;text-align:left;font-size:11px;}td{padding:6px;border-bottom:1px solid #eee;}</style></head><body><h2>'+biz+' — Rapport Ventes</h2><table><thead><tr><th>#</th><th>Date</th><th>Articles</th><th>Méthode</th><th>Total</th><th>Caissier</th></tr></thead><tbody>'+S.sales.map(function(s){return '<tr><td>'+s.num+'</td><td>'+new Date(s.date).toLocaleDateString('fr-FR')+'</td><td>'+s.items.map(function(i){return i.name+' ×'+i.qty;}).join(', ')+'</td><td>'+salePaymentLabel(s)+'</td><td>'+s.total.toLocaleString('fr-HT')+' HTG</td><td>'+(s.cashier||'')+'</td></tr>';}).join('')+'</tbody><tfoot><tr><td colspan="4"><strong>TOTAL</strong></td><td><strong>'+total.toLocaleString('fr-HT')+' HTG</strong></td><td></td></tr></tfoot></table></body></html>';var win=window.open('','_blank');if(win){win.document.write(html);win.document.close();win.print();}else notif('Autorisez les popups','err');}
function exportBackup(){if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}var backup={version:'3.0',date:new Date().toISOString(),bizname:S.settings.bizname||'Konektem',data:JSON.parse(JSON.stringify(S))};var json=JSON.stringify(backup,null,2);dlFile(json,'konektem-backup-'+dateStr()+'.json','application/json');notif('✅ Backup téléchargé','ok');}
function importBackup(inp){if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}var file=inp.files[0];if(!file)return;var r=new FileReader();r.onload=function(e){try{var backup=JSON.parse(e.target.result);if(!backup.data)throw new Error('Fichier invalide');if(!confirm('Restaurer? DONNÉES ACTUELLES REMPLACÉES!'))return;S=Object.assign({},S,backup.data);if(!S.connections)S.connections=[];if(!S.clients)S.clients=[];save();location.reload();}catch(err){notif('❌ Erreur backup: '+err.message,'err');}inp.value='';};r.readAsText(file);}

function financeDateInPeriod(date, period){
  var d=new Date(date), now=new Date();
  if(period==='today') return d.toDateString()===now.toDateString();
  if(period==='month') return d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear();
  return true;
}

function financeSales(period){
  return (S.sales||[]).filter(function(s){return !s.rembourse&&!s.isRetour&&financeDateInPeriod(s.date,period);});
}

function renderFinance(){
  var l=function(key){return financeText(key);};
  var periodEl=document.getElementById('finance-period');
  var period=periodEl?periodEl.value:'month';
  var sales=financeSales(period);
  var expenses=(S.depenses||[]).filter(function(e){return financeDateInPeriod(e.date,period);});
  var payroll=(S.payroll||[]).filter(function(p){return financeDateInPeriod(p.date,period);});
  var withdrawals=(S.retraits||[]).filter(function(r){return financeDateInPeriod(r.date,period);});
  var revenue=sales.reduce(function(t,s){return t+s.total;},0);
  var cost=sales.reduce(function(t,s){return t+s.items.reduce(function(n,i){return n+i.qty*(i.cost||0);},0);},0);
  var expenseTotal=expenses.reduce(function(t,e){return t+Number(e.amount||0);},0);
  var payrollTotal=payroll.reduce(function(t,p){return t+Number(p.amount||0);},0);
  var withdrawalTotal=withdrawals.reduce(function(t,r){return t+Number(r.amount||0);},0);
  var gross=revenue-cost, net=gross-expenseTotal-payrollTotal;
  var grossMargin=revenue?(gross/revenue)*100:0;
  var netMargin=revenue?(net/revenue)*100:0;
  var minNetMargin=Number(S.settings.minNetMargin||20);
  var maxWithdrawalPct=Number(S.settings.maxOwnerWithdrawalPct||30);
  var withdrawnFromNet=withdrawalTotal;
  var protectedNet=Math.max(0,net*minNetMargin/100);
  var safeWithdrawal=Math.max(0,Math.min(net*maxWithdrawalPct/100, net-protectedNet-withdrawnFromNet));
  var maxWithdrawal=Math.max(0,net*maxWithdrawalPct/100);
  var dateEl=document.getElementById('finance-date');
  if(dateEl) dateEl.textContent=new Date().toLocaleDateString(S.settings.language==='en'?'en-US':S.settings.language==='es'?'es-ES':'fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  var kpi=document.getElementById('finance-kpis');
  if(kpi) kpi.innerHTML=[
    ['💵',l('revenue'),revenue,'#22c55e',sales.length+' '+l('salesCount')],
    ['💸',l('expensesKpi'),expenseTotal,'#f97316',expenses.length+' '+l('expenseCount')],
    ['👥',l('paidSalary'),payrollTotal,'#8b5cf6',payroll.length+' '+l('payCount')],
    ['📈',l('netProfit'),net,net>=0?'#16a34a':'#ef4444',l('grossProfit')+' − '+l('expenses')]
  ].map(function(k){return '<div class="kpi" style="border-left-color:'+k[3]+'"><div class="kpi-lbl">'+k[0]+' '+k[1]+'</div><div class="kpi-val" style="color:'+k[3]+'">'+fmt(k[2])+'</div><div class="kpi-sub">'+k[4]+'</div></div>';}).join('');
  var summary=document.getElementById('finance-summary');
  if(summary) summary.innerHTML='<div style="display:grid;gap:7px;font-size:13px;">'
    +'<div class="trow"><span>'+l('revenue')+'</span><strong style="color:#22c55e">'+fmt(revenue)+'</strong></div>'
    +'<div class="trow"><span>'+l('grossCost')+'</span><strong style="color:#f59e0b">− '+fmt(cost)+'</strong></div>'
    +'<div class="trow"><span>'+l('grossProfit')+'</span><strong>'+fmt(gross)+'</strong></div>'
    +'<div class="trow"><span>'+l('operatingExpenses')+'</span><strong style="color:#f97316">− '+fmt(expenseTotal)+'</strong></div>'
    +'<div class="trow"><span>'+l('salary')+'</span><strong style="color:#8b5cf6">− '+fmt(payrollTotal)+'</strong></div>'
    +'<div class="trow main"><span>'+l('netProfit')+'</span><strong style="color:'+(net>=0?'#16a34a':'#ef4444')+'">'+fmt(net)+'</strong></div></div>';
  renderFinanceList('finance-expenses',expenses,'expense');
  renderFinanceList('finance-payroll',payroll,'payroll');
  renderOwnerWithdrawals(withdrawals);
  var minMarginInput=document.getElementById('finance-min-margin');
  var maxWithdrawalInput=document.getElementById('finance-max-withdrawal');
  if(minMarginInput) minMarginInput.value=minNetMargin;
  if(maxWithdrawalInput) maxWithdrawalInput.value=maxWithdrawalPct;
  var insights=document.getElementById('finance-insights');
  if(insights){
    var alerts=[];
    if(!revenue){
      alerts.push('ℹ️ '+l('empty'));
    } else if(net<0){
      alerts.push('🚨 <strong>Période en perte.</strong> Les dépenses ont dépassé le bénéfice brut. Protégez la trésorerie avant tout retrait.');
    } else {
      alerts.push('✅ <strong>Activité rentable.</strong> Marge brute '+grossMargin.toFixed(1)+' % · marge nette '+netMargin.toFixed(1)+' %.');
      if(netMargin<minNetMargin){
        alerts.push('⚠️ La marge nette est sous votre seuil de sécurité de '+minNetMargin+' %. Réduisez les dépenses ou ajustez les prix.');
      }
      if(withdrawalTotal>maxWithdrawal){
        alerts.push('🚨 Retraits au-dessus de la limite recommandée. Vous pouvez retirer au maximum '+fmt(maxWithdrawal)+' pour garder '+minNetMargin+' % comme réserve.');
      } else if(withdrawalTotal>0){
        alerts.push('🛡️ Retraits surveillés: '+fmt(withdrawalTotal)+' sur '+fmt(maxWithdrawal)+' autorisés selon votre règle.');
      }
      alerts.push('💡 Montant sécurisé à retirer cette période: <strong>'+fmt(safeWithdrawal)+'</strong>.');
    }
    var lowMarginItems=(S.products||[]).map(function(p){
      var price=Number(p.price||0), cost=Number(p.cost||0);
      var margin=price?(price-cost)/price*100:null;
      return {name:p.name,margin:margin};
    }).filter(function(p){return p.margin!==null&&p.margin<minNetMargin;}).sort(function(a,b){return a.margin-b.margin;}).slice(0,3);
    if(lowMarginItems.length){
      alerts.push('📦 Prix à réviser: '+lowMarginItems.map(function(p){return p.name+' ('+p.margin.toFixed(1)+' %)';}).join(', ')+'.');
    }
    insights.innerHTML=alerts.join('<br><br>');
  }
}

function renderFinanceList(id,list,type){
  var el=document.getElementById(id); if(!el)return;
  if(!list.length){el.innerHTML='<div style="color:var(--text3);font-size:12px;padding:14px 0;text-align:center">'+financeText('noData')+'</div>';return;}
  el.innerHTML=list.slice().sort(function(a,b){return new Date(b.date)-new Date(a.date);}).slice(0,6).map(function(item){
    var label=type==='expense'?(item.description||item.category||financeText('expenses')):(item.employeeName||financeText('payroll'));
    var sub=type==='expense'?(item.category||financeText('operation')):new Date(item.date).toLocaleDateString(S.settings.language==='en'?'en-US':S.settings.language==='es'?'es-ES':'fr-FR');
    return '<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border);"><div style="flex:1"><strong style="font-size:12px">'+label+'</strong><div style="font-size:10px;color:var(--text3)">'+sub+'</div></div><strong style="font-size:12px;color:'+(type==='expense'?'#f97316':'#8b5cf6')+'">− '+fmt(item.amount)+'</strong></div>';
  }).join('');
}

function renderOwnerWithdrawals(list){
  var el=document.getElementById('finance-withdrawals');
  if(!el)return;
  if(!list.length){
    el.innerHTML='<div style="color:var(--text3);font-size:12px;padding:14px 0;text-align:center">Aucun retrait enregistré</div>';
    return;
  }
  el.innerHTML=list.slice().sort(function(a,b){return new Date(b.date)-new Date(a.date);}).slice(0,6).map(function(item){
    return '<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border);">'
      +'<div style="flex:1"><strong style="font-size:12px">'+(item.description||'Retrait propriétaire')+'</strong><div style="font-size:10px;color:var(--text3)">'+new Date(item.date).toLocaleDateString('fr-FR')+'</div></div>'
      +'<strong style="font-size:12px;color:#eab308">− '+fmt(item.amount)+'</strong></div>';
  }).join('');
}

function saveFinanceGuardrails(){
  if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}
  var minInput=document.getElementById('finance-min-margin');
  var maxInput=document.getElementById('finance-max-withdrawal');
  var minMargin=Math.max(0,Math.min(100,Number(minInput&&minInput.value||20)));
  var maxWithdrawal=Math.max(0,Math.min(100,Number(maxInput&&maxInput.value||30)));
  S.settings.minNetMargin=minMargin;
  S.settings.maxOwnerWithdrawalPct=maxWithdrawal;
  save();
  renderFinance();
  if(isPremium()) pushBizDataToSupabase(getCurrentUserEmail());
  notif('🛡️ Règles financières mises à jour','ok');
}

function openOwnerWithdrawalForm(){
  if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}
  openFinanceModal('Retrait du propriétaire','<div class="fg"><label class="flbl">Description *</label><input class="finp" id="fw-desc" placeholder="Ex: Retrait personnel"></div><div class="fg"><label class="flbl">Montant *</label><input class="finp" id="fw-amount" type="number" min="1" placeholder="0"></div>',function(){
    var desc=document.getElementById('fw-desc').value.trim();
    var amount=Number(document.getElementById('fw-amount').value);
    if(!desc||amount<=0){notif('Description et montant obligatoires','err');return false;}
    var period='month';
    var sales=financeSales(period);
    var revenue=sales.reduce(function(t,s){return t+s.total;},0);
    var cost=sales.reduce(function(t,s){return t+s.items.reduce(function(n,i){return n+i.qty*(i.cost||0);},0);},0);
    var expenseTotal=(S.depenses||[]).filter(function(e){return financeDateInPeriod(e.date,period);}).reduce(function(t,e){return t+Number(e.amount||0);},0);
    var payrollTotal=(S.payroll||[]).filter(function(p){return financeDateInPeriod(p.date,period);}).reduce(function(t,p){return t+Number(p.amount||0);},0);
    var net=revenue-cost-expenseTotal-payrollTotal;
    var withdrawn=(S.retraits||[]).filter(function(r){return financeDateInPeriod(r.date,period);}).reduce(function(t,r){return t+Number(r.amount||0);},0);
    var maxPct=Number(S.settings.maxOwnerWithdrawalPct||30);
    var minPct=Number(S.settings.minNetMargin||20);
    var allowed=Math.max(0,Math.min(net*maxPct/100,net*(1-minPct/100)-withdrawn));
    if(amount>allowed){
      var proceed=confirm('⚠️ Ce retrait dépasse la limite recommandée pour protéger le bénéfice net. Limite actuelle: '+fmt(allowed)+'. Enregistrer quand même le retrait ?');
      if(!proceed)return false;
    }
    if(!S.retraits)S.retraits=[];
    var withdrawal={id:uid(),date:new Date().toISOString(),description:desc,amount:amount};
    S.retraits.unshift(withdrawal);
    save();
    renderFinance();
    if(isPremium())pushBizDataToSupabase(getCurrentUserEmail());
    sendOwnerPush('withdrawal','withdrawal:'+withdrawal.id,{amount:amount});
    notif('🏦 Retrait enregistré','ok');
    return true;
  });
}

function openFinanceModal(title,html,onSave){
  var old=document.getElementById('finance-form-mov');if(old)old.remove();
  var mov=document.createElement('div');mov.id='finance-form-mov';mov.className='mov show';
  var inner=document.createElement('div');inner.className='modal';inner.style.maxWidth='430px';
  inner.innerHTML='<h3>'+title+'</h3>'+html+'<div class="mfooter"><button class="btn-cancel" type="button" id="finance-cancel">'+financeText('cancel')+'</button><button class="btn-g" type="button" id="finance-save">'+financeText('save')+'</button></div>';
  mov.appendChild(inner);document.body.appendChild(mov);
  mov.addEventListener('click',function(e){if(e.target===mov)mov.remove();});
  document.getElementById('finance-cancel').onclick=function(){mov.remove();};
  document.getElementById('finance-save').onclick=function(){if(onSave(mov))mov.remove();};
}

function openExpenseForm(){
  if(!can('finance')){notif('Accès refusé.','err');return;}
  var categories=(FINANCE_LABELS[S.settings.language||'fr']||FINANCE_LABELS.fr).categories||[];
  openFinanceModal(financeText('newExpense'),'<div class="fg"><label class="flbl">'+financeText('description')+' *</label><input class="finp" id="fx-desc" placeholder="..."></div><div class="f2"><div class="fg"><label class="flbl">'+financeText('category')+'</label><select class="fsel" id="fx-cat">'+categories.map(function(category){return '<option>'+category+'</option>';}).join('')+'</select></div><div class="fg"><label class="flbl">'+financeText('amount')+' *</label><input class="finp" id="fx-amount" type="number" min="0" placeholder="0"></div></div>',function(){
    var desc=document.getElementById('fx-desc').value.trim(),amount=Number(document.getElementById('fx-amount').value);
    if(!desc||!amount){notif(financeText('requiredExpense'),'err');return false;}
    var expense={id:uid(),date:new Date().toISOString(),description:desc,category:document.getElementById('fx-cat').value,amount:amount};
    S.depenses.unshift(expense);save();renderFinance();if(isPremium())pushBizDataToSupabase(getCurrentUserEmail());sendOwnerPush('expense','expense:'+expense.id,{amount:amount});notif(financeText('savedExpense'),'ok');return true;
  });
}

function openPayrollForm(){
  if(!can('finance')){notif('Accès refusé.','err');return;}
  openFinanceModal(financeText('paySalaryTitle'),'<div class="fg"><label class="flbl">'+financeText('employee')+' *</label><input class="finp" id="py-emp" autocomplete="off"></div><div class="fg"><label class="flbl">'+financeText('salaryAmount')+' *</label><input class="finp" id="py-amount" type="number" min="0" placeholder="0"></div>',function(){
    var employeeName=document.getElementById('py-emp').value.trim(),amount=Number(document.getElementById('py-amount').value);
    if(!employeeName||!amount){notif(financeText('requiredEmployee'),'err');return false;}
    var payrollEntry={id:uid(),date:new Date().toISOString(),employeeName:employeeName,amount:amount};
    S.payroll.unshift(payrollEntry);save();renderFinance();if(isPremium())pushBizDataToSupabase(getCurrentUserEmail());sendOwnerPush('payroll','payroll:'+payrollEntry.id,{amount:amount});notif(financeText('savedSalary'),'ok');return true;
  });
}

// ── RAPPORT JOURNALIER ──
function genRapportJournalier(){
  if(!can('backoffice')){notif('Accès refusé.','err');return;}
  var today=new Date().toDateString();
  var ventes=S.sales.filter(function(s){return !s.isRetour&&new Date(s.date).toDateString()===today;});
  var totalV=ventes.reduce(function(a,s){return a+s.total;},0);
  var methods={cash:0,moncash:0,natcash:0},otherMethods={};
  ventes.forEach(function(s){var kind=salePaymentMethod(s);if(Object.prototype.hasOwnProperty.call(methods,kind))methods[kind]+=Number(s.total)||0;else otherMethods[s.method]=(otherMethods[s.method]||0)+(Number(s.total)||0);});
  var rapport='📊 RAPPORT — '+(S.settings.bizname||'Konektem')+'\n'+new Date().toLocaleDateString('fr-FR',{weekday:'long',year:'numeric',month:'long',day:'numeric'})+'\n━━━━━━━━━━━━━━━━━━━━\n✅ Ventes: '+ventes.length+' · '+fmt(totalV)+'\n';
  rapport+='  '+paymentText('cash')+': '+fmt(methods.cash)+'\n  MonCash: '+fmt(methods.moncash)+'\n  NatCash: '+fmt(methods.natcash)+'\n';
  Object.entries(otherMethods).forEach(function(m){rapport+='  '+m[0]+': '+fmt(m[1])+'\n';});
  rapport+='━━━━━━━━━━━━━━━━━━━━\nKonektem POS · RIVAYO-TECH';
  var old=document.getElementById('rapport-mov');if(old)old.remove();
  var mov=document.createElement('div');mov.id='rapport-mov';mov.className='mov show';
  var inner=document.createElement('div');inner.className='modal';inner.style.maxWidth='400px';
  var h3=document.createElement('h3');h3.textContent='Rapport Journalier';inner.appendChild(h3);
  var pre=document.createElement('pre');pre.style.cssText='background:var(--bg);border-radius:8px;padding:14px;font-size:12px;line-height:1.6;overflow-x:auto;font-family:monospace;white-space:pre-wrap;';pre.textContent=rapport;inner.appendChild(pre);
  var footer=document.createElement('div');footer.className='mfooter';
  var btnF=document.createElement('button');btnF.className='btn-cancel';btnF.textContent='Fermer';btnF.onclick=function(){mov.remove();};
  var btnS=document.createElement('button');btnS.className='btn-g';btnS.textContent='WhatsApp';
  btnS.onclick=function(){window.open('https://wa.me/'+WHATSAPP_NUM+'?text='+encodeURIComponent(rapport),'_blank');};
  footer.appendChild(btnF);footer.appendChild(btnS);inner.appendChild(footer);mov.appendChild(inner);document.body.appendChild(mov);
  window._currentRapport=rapport;
}

// ── SCANNER ──
var scanStream=null, scanInterval=null;
function openScanner(){
  var overlay=document.getElementById('scanOverlay');overlay.classList.remove('hidden');
  document.getElementById('scanResult').innerHTML='';document.getElementById('scanManualInp').value='';
  var statusEl=document.getElementById('scanStatus');
  setTimeout(function(){document.getElementById('scanManualInp').focus();},200);
  if(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia){
    if(statusEl)statusEl.textContent='📷 Démarrage caméra...';
    navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})
    .then(function(stream){
      scanStream=stream;var video=document.getElementById('scanVideo');video.srcObject=stream;video.play();
      if('BarcodeDetector' in window){
        if(statusEl)statusEl.textContent='📷 Caméra active — montrez le barcode';
        var detector=new BarcodeDetector({formats:['ean_13','ean_8','code_128','code_39','qr_code','upc_a']});
        scanInterval=setInterval(function(){if(video.readyState===video.HAVE_ENOUGH_DATA){detector.detect(video).then(function(barcodes){if(barcodes.length>0)handleScanResult(barcodes[0].rawValue);}).catch(function(){});}},500);
      } else {if(statusEl)statusEl.textContent='⚠️ Scan auto non disponible — tapez le code';}
    }).catch(function(){if(statusEl)statusEl.textContent='⚠️ Caméra bloquée — tapez le code (Chrome recommandé)';var fb=document.getElementById('scan-frame-box');if(fb)fb.style.display='none';});
  } else {if(statusEl)statusEl.textContent='⚠️ Caméra non disponible';var fb=document.getElementById('scan-frame-box');if(fb)fb.style.display='none';}
}
function closeScanner(){
  var overlay=document.getElementById('scanOverlay');if(overlay)overlay.classList.add('hidden');
  if(scanInterval){clearInterval(scanInterval);scanInterval=null;}
  if(scanStream){scanStream.getTracks().forEach(function(t){t.stop();});scanStream=null;}
  var video=document.getElementById('scanVideo');if(video)video.srcObject=null;
}
function handleScanResult(code){if(scanInterval){clearInterval(scanInterval);scanInterval=null;}scanSearch(code);}
function scanManualLookup(){ var code=document.getElementById('scanManualInp').value.trim();if(!code){showScanResult('err','Entrez un code ou nom');return;}showScanResult('info','Recherche: <strong>'+code+'</strong>...');scanSearch(code); }
function scanLiveSearch(val){ if(!val||val.length<2){document.getElementById('scanResult').innerHTML='';return;}var q=val.toLowerCase();var found=S.products.filter(function(p){return p.name.toLowerCase().indexOf(q)>-1||(p.barcode&&p.barcode.indexOf(val)>-1);}).slice(0,4);if(!found.length){showScanResult('info','Aucun article pour: <strong>'+val+'</strong>');return;}showScanResults(found); }

// ── INVENTAIRE PHYSIQUE ──
function startInventairePhysique(){
  var old=document.getElementById('inv-phys-mov');if(old)old.remove();
  var mov=document.createElement('div');mov.id='inv-phys-mov';mov.className='mov show';
  var inner=document.createElement('div');inner.className='modal';inner.style.cssText='max-width:560px;max-height:80vh;overflow-y:auto;';
  var h3=document.createElement('h3');h3.textContent='Inventaire Physique';inner.appendChild(h3);
  var tbl=document.createElement('table');tbl.className='dtable';
  tbl.innerHTML='<thead><tr><th>Article</th><th>Système</th><th>Compté</th></tr></thead><tbody>';
  var tbody=tbl.querySelector('tbody');
  S.products.filter(function(p){return p.stock!==999;}).forEach(function(p){
    var tr=document.createElement('tr');
    tr.innerHTML='<td><strong>'+p.name+'</strong></td><td style="text-align:center">'+p.stock+'</td><td><input type="number" id="phys-'+p.id+'" value="'+p.stock+'" min="0" data-sys="'+p.stock+'" style="width:70px;border:1.5px solid var(--border);border-radius:5px;padding:5px;text-align:center;" oninput="var c=parseInt(this.value)||0,s=parseInt(this.dataset.sys);this.style.borderColor=c>s?\'#22c55e\':c<s?\'#ef4444\':\'var(--border)\';"></td>';
    tbody.appendChild(tr);
  });
  inner.appendChild(tbl);
  var footer=document.createElement('div');footer.className='mfooter';
  var btnA=document.createElement('button');btnA.className='btn-cancel';btnA.textContent='Annuler';btnA.onclick=function(){mov.remove();};
  var btnC=document.createElement('button');btnC.className='btn-g';btnC.textContent='Appliquer';
  btnC.onclick=function(){
    var corrections=0;
    S.products.forEach(function(p){if(p.stock===999)return;var inp=document.getElementById('phys-'+p.id);if(!inp)return;var n=parseInt(inp.value);if(!isNaN(n)&&n!==p.stock){p.stock=n;corrections++;}});
    save();mov.remove();renderProds();renderInv();notif('✅ Inventaire: '+corrections+' correction(s)','ok');
  };
  footer.appendChild(btnA);footer.appendChild(btnC);inner.appendChild(footer);mov.appendChild(inner);
  mov.addEventListener('click',function(e){if(e.target===mov)mov.remove();});document.body.appendChild(mov);
}

// ── INIT FINAL ──
document.querySelectorAll('.mov').forEach(function(m){ m.addEventListener('click',function(e){if(e.target===m)m.classList.remove('show');}); });


// ── NOTIF ──
var notifT=null;
function notif(msg,type){
  var el=document.getElementById('notif');
  if(!el)return;
  el.textContent=msg;
  el.className='notif show '+(type||'');
  clearTimeout(notifT);
  notifT=setTimeout(function(){el.classList.remove('show');},3000);
}

// ── RENDERBO KONPLÈ ──
function renderBO(){
  var boDate = document.getElementById('bo-date');
  if(boDate) boDate.textContent = '📅 ' + new Date().toLocaleDateString('fr-FR',{
    weekday:'long', year:'numeric', month:'long', day:'numeric'
  });

  var today     = new Date().toDateString();
  var thisMon   = new Date().getMonth() + '-' + new Date().getFullYear();
  var allS      = S.sales.filter(function(s){ return !s.rembourse && !s.isRetour; });
  var todayS    = allS.filter(function(s){ return new Date(s.date).toDateString() === today; });
  var monthS    = allS.filter(function(s){
    var d = new Date(s.date);
    return (d.getMonth() + '-' + d.getFullYear()) === thisMon;
  });

  function calcRev(arr)  { return arr.reduce(function(a,s){ return a+s.total; },0); }
  function calcCout(arr) {
    return arr.reduce(function(a,s){
      return a + s.items.reduce(function(b,it){ return b + it.qty*(it.cost||0); },0);
    },0);
  }

  var todayRev   = calcRev(todayS),  todayCout  = calcCout(todayS),  todayBen  = todayRev  - todayCout;
  var monthRev   = calcRev(monthS),  monthCout  = calcCout(monthS),  monthBen  = monthRev  - monthCout;
  var totalRev   = calcRev(allS),    totalCout  = calcCout(allS),    totalBen  = totalRev  - totalCout;
  var margePct   = totalRev > 0 ? Math.round((totalBen/totalRev)*100) : 0;
  var stockVal   = S.products.reduce(function(a,p){
    return a + ((p.stock!==999?p.stock:0)*(p.cost||0));
  },0);
  var nbEpuise   = S.products.filter(function(p){return p.stock===0;}).length;

  // ── KPI JODI A (3 kard) ──
  var kpi = document.getElementById('kpiGrid');
  if(kpi){
    kpi.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:16px;';
    var kpis = [
      {ico:'💵', lbl:'REVENU AUJOURD\'HUI', val:fmt(todayRev),
       sub:todayS.length+' vente(s)', clr:'#22c55e', bg:'rgba(34,197,94,.08)', bdr:'rgba(34,197,94,.25)'},
      {ico:'🛒', lbl:'COÛT DES ACHATS', val:fmt(todayCout),
       sub:'Prix coût vendus', clr:'#f59e0b', bg:'rgba(245,158,11,.08)', bdr:'rgba(245,158,11,.25)'},
      {ico:'📈', lbl:'BÉNÉFICE NET', val:fmt(todayBen),
       sub:'Revenu − Coût achat', clr:todayBen>=0?'#22c55e':'#ef4444',
       bg:todayBen>=0?'rgba(34,197,94,.08)':'rgba(239,68,68,.08)',
       bdr:todayBen>=0?'rgba(34,197,94,.25)':'rgba(239,68,68,.25)'},
      {ico:'📦', lbl:'VALEUR STOCK', val:fmt(stockVal),
       sub:S.products.filter(function(p){return p.stock!==999&&p.stock>0;}).length+' articles',
       clr:'#3b82f6', bg:'rgba(59,130,246,.08)', bdr:'rgba(59,130,246,.25)'}
    ];
    kpi.innerHTML = kpis.map(function(k){
      return '<div style="background:'+k.bg+';border:1.5px solid '+k.bdr+';border-radius:12px;padding:16px;">'
        +'<div style="font-size:11px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px;">'+k.ico+' '+k.lbl+'</div>'
        +'<div style="font-size:24px;font-weight:900;color:'+k.clr+';margin-bottom:3px;">'+k.val+'</div>'
        +'<div style="font-size:11px;color:var(--text3);">'+k.sub+'</div>'
        +'</div>';
    }).join('');
  }

  // ── TABLEAU FINANSYE DETAYE ──
  var summary = document.getElementById('bo-summary');
  if(!summary){
    summary = document.createElement('div');
    summary.id = 'bo-summary';
    var kpiEl = document.getElementById('kpiGrid');
    if(kpiEl && kpiEl.parentNode) kpiEl.parentNode.insertBefore(summary, kpiEl.nextSibling);
  }

  var c = function(v,pos){ return '<span style="color:'+(v>=0?pos||'#22c55e':'#ef4444');+'">'+fmt(v)+'</span>'; };

  summary.innerHTML =
    // Tablo prensipal
    '<div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;overflow:hidden;margin-bottom:14px;">'
    +'<div style="background:rgba(34,197,94,.07);padding:10px 16px;font-size:12px;font-weight:800;color:var(--text3);letter-spacing:.5px;border-bottom:1px solid var(--border);">ANALYSE FINANCIÈRE</div>'
    +'<table style="width:100%;border-collapse:collapse;">'
    +'<thead><tr style="border-bottom:1px solid var(--border);">'
    +'<th style="padding:9px 14px;text-align:left;font-size:11px;color:var(--text3);font-weight:700;"></th>'
    +'<th style="padding:9px 14px;text-align:right;font-size:11px;color:var(--text3);font-weight:700;">Aujourd\'hui</th>'
    +'<th style="padding:9px 14px;text-align:right;font-size:11px;color:var(--text3);font-weight:700;">Ce mois</th>'
    +'<th style="padding:9px 14px;text-align:right;font-size:11px;color:var(--text3);font-weight:700;">Total général</th>'
    +'</tr></thead><tbody>'

    // Reveni (lajan kliyan peye)
    +'<tr style="border-bottom:1px solid rgba(255,255,255,.05);">'
    +'<td style="padding:11px 14px;font-size:13px;"><strong>💵 Chiffre d\'affaires</strong><br><span style="font-size:10px;color:var(--text3);">Total reçu des clients</span></td>'
    +'<td style="padding:11px 14px;text-align:right;font-size:14px;font-weight:800;color:#22c55e;">'+fmt(todayRev)+'</td>'
    +'<td style="padding:11px 14px;text-align:right;font-size:14px;font-weight:800;color:#22c55e;">'+fmt(monthRev)+'</td>'
    +'<td style="padding:11px 14px;text-align:right;font-size:14px;font-weight:800;color:#22c55e;">'+fmt(totalRev)+'</td>'
    +'</tr>'

    // Koût achats (sa ou te depanse pou achte pwodwi)
    +'<tr style="border-bottom:1px solid rgba(255,255,255,.05);">'
    +'<td style="padding:11px 14px;font-size:13px;"><strong>🛒 Coût d\'achat</strong><br><span style="font-size:10px;color:var(--text3);">Prix coût des articles vendus</span></td>'
    +'<td style="padding:11px 14px;text-align:right;font-size:14px;font-weight:800;color:#f59e0b;">− '+fmt(todayCout)+'</td>'
    +'<td style="padding:11px 14px;text-align:right;font-size:14px;font-weight:800;color:#f59e0b;">− '+fmt(monthCout)+'</td>'
    +'<td style="padding:11px 14px;text-align:right;font-size:14px;font-weight:800;color:#f59e0b;">− '+fmt(totalCout)+'</td>'
    +'</tr>'

    // Benefis net (GRAS)
    +'<tr style="background:'+(totalBen>=0?'rgba(34,197,94,.06)':'rgba(239,68,68,.06)'+';border-top:2px solid '+(totalBen>=0?'rgba(34,197,94,.3)':'rgba(239,68,68,.3)'))+'">'
    +'<td style="padding:13px 14px;font-size:14px;font-weight:900;">📈 BÉNÉFICE NET<br><span style="font-size:10px;color:var(--text3);font-weight:400;">Chiffre d\'affaires − Coût</span></td>'
    +'<td style="padding:13px 14px;text-align:right;font-size:16px;font-weight:900;color:'+(todayBen>=0?'#22c55e':'#ef4444')+';">'+fmt(todayBen)+'</td>'
    +'<td style="padding:13px 14px;text-align:right;font-size:16px;font-weight:900;color:'+(monthBen>=0?'#22c55e':'#ef4444')+';">'+fmt(monthBen)+'</td>'
    +'<td style="padding:13px 14px;text-align:right;font-size:16px;font-weight:900;color:'+(totalBen>=0?'#22c55e':'#ef4444')+';">'+fmt(totalBen)+'</td>'
    +'</tr>'

    +'</tbody></table></div>'

    // Kard estatistik anba
    +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:16px;">'
    +'<div style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:13px;">'
    +'<div style="font-size:10px;color:var(--text3);font-weight:700;margin-bottom:4px;">📊 MARGE BÉNÉF.</div>'
    +'<div style="font-size:22px;font-weight:900;color:'+(margePct>=0?'#22c55e':'#ef4444')+';">'+margePct+'%</div>'
    +'<div style="font-size:10px;color:var(--text3);">Bénéf. / CA total</div>'
    +'</div>'
    +'<div style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:13px;">'
    +'<div style="font-size:10px;color:var(--text3);font-weight:700;margin-bottom:4px;">📦 VALEUR STOCK</div>'
    +'<div style="font-size:22px;font-weight:900;color:#3b82f6;">'+fmt(stockVal)+'</div>'
    +'<div style="font-size:10px;color:var(--text3);">Capital immobilisé</div>'
    +'</div>'
    +'<div style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:13px;">'
    +'<div style="font-size:10px;color:var(--text3);font-weight:700;margin-bottom:4px;">🔴 ÉPUISÉS</div>'
    +'<div style="font-size:22px;font-weight:900;color:#ef4444;">'+nbEpuise+'</div>'
    +'<div style="font-size:10px;color:var(--text3);">sur '+S.products.length+' articles</div>'
    +'</div>'
    +'<div style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:13px;">'
    +'<div style="font-size:10px;color:var(--text3);font-weight:700;margin-bottom:4px;">🧾 VENTES TOTAL</div>'
    +'<div style="font-size:22px;font-weight:900;color:var(--accent);">'+allS.length+'</div>'
    +'<div style="font-size:10px;color:var(--text3);">transactions</div>'
    +'</div>'
    +'</div>';

  // ── Grafik 7 jou (Reveni + Benefis) ──
  var days = [];
  for(var di=6;di>=0;di--){
    var d=new Date(); d.setDate(d.getDate()-di);
    var ds=d.toDateString();
    var dayS=allS.filter(function(s){return new Date(s.date).toDateString()===ds;});
    var dRev=calcRev(dayS), dCout=calcCout(dayS);
    days.push({label:d.toLocaleDateString('fr-FR',{weekday:'short'}), rev:dRev, ben:dRev-dCout});
  }
  var mx=Math.max.apply(null,days.map(function(d){return d.rev;}).concat([1]));
  var cbars=document.getElementById('cbars');
  if(cbars) cbars.innerHTML=days.map(function(d){
    var hr=Math.max(4,Math.round((d.rev/mx)*100));
    var hb=Math.max(0,Math.round((Math.max(0,d.ben)/mx)*100));
    return '<div class="cw">'
      +'<div style="position:relative;height:'+hr+'px;">'
      +'<div style="position:absolute;bottom:0;width:100%;height:'+hr+'px;background:rgba(34,197,94,.2);border-radius:4px 4px 0 0;"></div>'
      +'<div style="position:absolute;bottom:0;width:100%;height:'+hb+'px;background:#22c55e;border-radius:4px 4px 0 0;"></div>'
      +(d.rev?'<div class="cv">'+Math.round(d.rev/1000)+'k</div>':'')
      +'</div><div class="cl">'+d.label+'</div></div>';
  }).join('');

  // Légende
  var lg=document.getElementById('chart-legend');
  if(!lg){
    lg=document.createElement('div');lg.id='chart-legend';
    lg.style.cssText='display:flex;gap:16px;margin-top:6px;justify-content:flex-end;flex-wrap:wrap;';
    var cb=document.getElementById('cbars');
    if(cb&&cb.parentNode)cb.parentNode.appendChild(lg);
  }
  lg.innerHTML='<span style="font-size:11px;color:var(--text3);display:flex;align-items:center;gap:4px;">'
    +'<span style="width:10px;height:10px;border-radius:2px;background:rgba(34,197,94,.3);display:inline-block;"></span>Chiffre d\'affaires</span>'
    +'<span style="font-size:11px;color:var(--text3);display:flex;align-items:center;gap:4px;">'
    +'<span style="width:10px;height:10px;border-radius:2px;background:#22c55e;display:inline-block;"></span>Bénéfice net</span>';

  // ── Top Articles ak Revenu + Koût + Benefis ──
  var sold={};
  allS.forEach(function(s){
    s.items.forEach(function(it){
      if(!sold[it.id])sold[it.id]=Object.assign({},it,{ts:0,tr:0,tc:0});
      sold[it.id].ts+=it.qty; sold[it.id].tr+=it.qty*it.price; sold[it.id].tc+=it.qty*(it.cost||0);
    });
  });
  var top=Object.values(sold).sort(function(a,b){return b.tr-a.tr;}).slice(0,5);
  var topList=document.getElementById('topList');
  if(topList){
    topList.innerHTML=top.length?top.map(function(p,i){
      var ben=p.tr-p.tc;
      var marg=p.tr>0?Math.round((ben/p.tr)*100):0;
      return '<div style="padding:12px 0;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px;">'
        +'<div style="font-size:12px;font-weight:700;color:var(--text3);width:22px;">#'+(i+1)+'</div>'
        +'<div style="font-size:20px;">'+getEmoji(p.category,S.settings.sector)+'</div>'
        +'<div style="flex:1;">'
        +'<div style="font-size:13px;font-weight:700;">'+p.name+'</div>'
        +'<div style="font-size:10px;color:var(--text3);">'+p.ts+' vendu(s)</div>'
        +'</div>'
        +'<div style="text-align:right;margin-right:12px;">'
        +'<div style="font-size:9px;color:var(--text3);">Revenu</div>'
        +'<div style="font-size:13px;font-weight:700;color:#22c55e;">'+fmt(p.tr)+'</div>'
        +'</div>'
        +'<div style="text-align:right;margin-right:12px;">'
        +'<div style="font-size:9px;color:var(--text3);">Coût</div>'
        +'<div style="font-size:13px;font-weight:700;color:#f59e0b;">−'+fmt(p.tc)+'</div>'
        +'</div>'
        +'<div style="text-align:right;">'
        +'<div style="font-size:9px;color:var(--text3);">Bénéfice</div>'
        +'<div style="font-size:13px;font-weight:800;color:'+(ben>=0?'#22c55e':'#ef4444')+';">'+fmt(ben)+'</div>'
        +'<div style="font-size:9px;color:'+(marg>=0?'#22c55e':'#ef4444')+';">'+marg+'%</div>'
        +'</div>'
        +'</div>';
    }).join('')
    :'<div style="color:var(--text3);font-size:13px;text-align:center;padding:20px;">Aucune vente encore</div>';
  }

  renderBoV(); renderBoS(); renderBoE();
}

function renderBoE(){
  var emp={};
  S.sales.forEach(function(s){
    var id=s.cashierUserId||s.cashier_user_id||s.cashier||'unknown';
    var name=s.cashierName||s.cashier_name||s.cashier||'Caissier';
    if(!emp[id])emp[id]={name:name,count:0,total:0};
    emp[id].count++;emp[id].total+=Number(s.total)||0;
  });
  var list=Object.values(emp).sort(function(a,b){return b.total-a.total;});
  var body=document.getElementById('boEB');
  if(!body)return;
  if(!list.length){body.innerHTML='<tr><td colspan="4" style="text-align:center;color:var(--text3);padding:20px">Aucune donnée</td></tr>';return;}
  body.innerHTML=list.map(function(e){return '<tr><td><strong>👤 '+e.name+'</strong></td><td>'+e.count+'</td><td>'+fmt(e.total)+'</td><td>'+fmt(e.count?e.total/e.count:0)+'</td></tr>';}).join('');
}


// ══════════════════════════════════════════════════════
// FONKSYON MANKE — AJOUTE
// ══════════════════════════════════════════════════════

function openSb(){ document.getElementById('sidebar').classList.add('open'); }

function viewSale(saleId){
  var s = S.sales.find(function(x){ return x.id===saleId; });
  if(!s){ notif('Vente introuvable','err'); return; }
  var d = new Date(s.date);
  var ds = d.toLocaleDateString('fr-FR') + ' ' + d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  var items = s.items.map(function(i){
    return '<div class="r-row"><span>'+ i.name +' ×'+ i.qty +'</span><span>'+ fmt(i.price*i.qty) +'</span></div>';
  }).join('');
  var html = '<div class="receipt">'
    + '<div class="r-logo">'+ (S.settings.bizname||'Konektem') +'</div>'
    + '<div class="r-sub">Vente #'+ s.num +' — '+ ds +'</div>'
    + (s.cashier ? '<div class="r-sub">Caissier: '+ s.cashier +'</div>' : '')
    + (s.clientNom ? '<div class="r-sub">Client: '+ s.clientNom +'</div>' : '')
    + '<div class="r-div"></div>'
    + items
    + '<div class="r-div"></div>'
    + (s.discount ? '<div class="r-row"><span>Remise</span><span>-'+ fmt(s.discount) +'</span></div>' : '')
    + (s.tax ? '<div class="r-row"><span>Taxe</span><span>'+ fmt(s.tax) +'</span></div>' : '')
    + '<div class="r-row r-tot"><span>TOTAL</span><span>'+ fmt(s.total) +'</span></div>'
    + '<div class="r-row"><span>Paiement</span><span>'+ salePaymentLabel(s) +'</span></div>'
    + (s.rendu ? '<div class="r-row"><span>Monnaie rendue</span><span>'+ fmt(s.rendu) +'</span></div>' : '')
    + (s.rembourse ? '<div class="r-sub" style="color:#ef4444;font-weight:700;">🔄 REMBOURSÉ</div>' : '')
    + '</div>';
  var recEl = document.getElementById('recContent');
  if(recEl) recEl.innerHTML = html;
  document.getElementById('recMov').classList.add('show');
}

function deleteSale(saleId){
  if(!can('supprime_vente')){ notif('Accès refusé','err'); return; }
  if(!confirm('Supprimer cette vente définitivement ?')) return;
  if(!navigator.onLine){notif('Connexion Internet requise pour supprimer une vente.','err');return;}
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_sales?id=eq.'
    +encodeURIComponent(saleId)+'&business_id=eq.'+encodeURIComponent(CURRENT_BIZ_ID),
    {method:'DELETE'}).then(function(response){
      if(!response.ok)throw new Error('Suppression refusée ('+response.status+').');
      S.sales=S.sales.filter(function(sale){return sale.id!==saleId;});
      save();renderRecu();pullFromCloud();notif('🗑️ Vente supprimée','ok');
    }).catch(function(error){notif('❌ '+error.message,'err');});
}

function openRetourModal(saleId){
  if(!can('remboursement')){notif('Accès refusé','err');return;}
  var s = S.sales.find(function(x){ return x.id===saleId; });
  if(!s){ notif('Vente introuvable','err'); return; }
  if(s.rembourse){ notif('Déjà remboursé','err'); return; }
  var old = document.getElementById('retourMov'); if(old) old.remove();
  var mov = document.createElement('div'); mov.id='retourMov'; mov.className='mov show';
  var inner = document.createElement('div'); inner.className='modal'; inner.style.maxWidth='460px';
  var d = new Date(s.date).toLocaleDateString('fr-FR');
  var items = s.items.map(function(i){
    return '<div class="r-row" style="padding:6px 0;border-bottom:1px solid var(--border);">'
      + '<span>'+ i.name +' ×'+ i.qty +'</span><span style="color:var(--accent);">'+ fmt(i.price*i.qty) +'</span></div>';
  }).join('');
  inner.innerHTML = '<h3>↩️ Retour — Vente #'+ s.num +'</h3>'
    + '<div style="font-size:12px;color:var(--text3);margin-bottom:12px;">Du '+ d +' · Total: '+ fmt(s.total) +'</div>'
    + '<div style="max-height:200px;overflow-y:auto;margin-bottom:12px;">'+ items +'</div>'
    + '<div class="fg"><label class="flbl">Motif du retour</label>'
    + '<input class="finp" id="retour-motif" placeholder="Ex: Produit défectueux..."></div>'
    + '<div id="retour-footer" class="mfooter"></div>';
  mov.appendChild(inner); document.body.appendChild(mov);
  mov.addEventListener('click', function(e){ if(e.target===mov) mov.remove(); });
  var btnC = document.createElement('button'); btnC.className='btn-cancel'; btnC.textContent='Annuler';
  btnC.onclick = function(){ mov.remove(); };
  var btnA = document.createElement('button'); btnA.className='btn-g'; btnA.textContent='✅ Confirmer remboursement';
  (function(sid){ btnA.onclick = function(){
    var motif = document.getElementById('retour-motif').value;
    var sale = S.sales.find(function(x){ return x.id===sid; });
    if(!sale) return;
    applyRefund(sale,motif);
  };})(saleId);
  var footer = document.getElementById('retour-footer');
  footer.appendChild(btnC); footer.appendChild(btnA);
}

function renderTickets(){
  var body = document.getElementById('ticketsBody'); if(!body) return;
  var tickets = S.tickets||[];
  if(!tickets.length){
    body.innerHTML='<div style="text-align:center;color:var(--text3);padding:40px;">Aucun ticket ouvert</div>';
    return;
  }
  body.innerHTML='';
  tickets.forEach(function(t){
    var card = document.createElement('div'); card.className='hcard';
    var d = new Date(t.date).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
    card.innerHTML = '<div class="hc-num">#'+t.num+'</div>'
      + '<div class="hc-info"><div class="hc-date">🕐 '+d+'</div>'
      + '<div class="hc-items">'+(t.name||'Ticket sans nom')+' — '+(t.items.length)+' article(s)</div></div>'
      + '<div class="hc-tot">'+fmt(t.items.reduce(function(a,i){return a+i.price*i.qty;},0))+'</div>';
    var btnL = document.createElement('button'); btnL.className='abt'; btnL.textContent='📂 Charger';
    (function(tid){ btnL.onclick = function(){
      var tk = (S.tickets||[]).find(function(x){return x.id===tid;});
      if(!tk) return;
      S.cart = tk.items.slice();
      S.tickets = (S.tickets||[]).filter(function(x){return x.id!==tid;});
      save(); renderCart(); nav('vente'); notif('📂 Ticket chargé dans le panier','ok');
    };})(t.id);
    var btnD = document.createElement('button'); btnD.className='abt del'; btnD.textContent='🗑️';
    (function(tid){ btnD.onclick = function(){
      S.tickets = (S.tickets||[]).filter(function(x){return x.id!==tid;});
      save(); renderTickets(); notif('Ticket supprimé');
    };})(t.id);
    card.appendChild(btnL); card.appendChild(btnD);
    body.appendChild(card);
  });
}

function renderMonPlan(){
  var el = document.getElementById('monplan-body'); if(!el) return;
  var plan = S.settings.plan||'trial';
  var trialStart = new Date(S.settings.trialStart||Date.now());
  var trialDays = TRIAL_DAYS;
  var elapsed = Math.floor((Date.now()-trialStart)/86400000);
  var remaining = Math.max(0, trialDays - elapsed);
  var isPrem = plan==='premium';
  var premDate = S.settings.premiumDate ? new Date(S.settings.premiumDate).toLocaleDateString('fr-FR') : '—';
  var selectedPlan = S.selPlanId||'mensuel';
  el.innerHTML = '<div style="max-width:480px;margin:0 auto;">'
    + '<div class="kpi '+(isPrem?'bl':'or')+'" style="margin-bottom:16px;padding:20px;">'
    + '<div style="font-size:28px;margin-bottom:6px;">'+(isPrem?'⭐ Premium':'⏳ Essai gratuit')+'</div>'
    + '<div style="font-size:15px;font-weight:700;">'+(isPrem?'Actif depuis '+premDate:remaining+' jour(s) restant(s) sur '+trialDays)+'</div>'
    + '</div>'
    + '<div style="background:var(--bg);border:1px solid var(--border);border-radius:var(--r);padding:20px;margin-bottom:16px;">'
      + '<h3 style="margin-bottom:12px;">'+(isPrem?'Renouveler Premium':'Passer Premium')+'</h3>'
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;">'
      + '<div class="plan-card '+(selectedPlan==='mensuel'?'sel':'')+'" onclick="selPlanLocal(this,\'mensuel\')">'
      + '<div class="plan-title">Mensuel</div><div class="plan-price">20 USD</div><div class="plan-per">/ mois</div></div>'
      + '<div class="plan-card '+(selectedPlan==='annuel'?'sel':'')+'" onclick="selPlanLocal(this,\'annuel\')">'
      + '<div class="plan-title">Annuel</div><div class="plan-price">100 USD</div>'
      + '<div class="plan-per">/ an</div></div>'
      + '</div>'
      + '<button class="btn-g" style="margin-top:14px;width:100%" onclick="do4Poch()">💳 '+(isPrem?'Renouveler':'Peye')+' ak 4Poch</button>'
      + '<div style="font-size:12px;color:var(--text3);margin-top:9px;">Peman an verifye sou 4Poch anvan Premium aktive.</div>'
      + '</div>'
    + '</div>';
}

function renderBackupInfo(){
  var el = document.getElementById('backupBody'); if(!el) return;
  var sales = S.sales.length;
  var prods = S.products.length;
  var clients = (S.clients||[]).length;
  var size = JSON.stringify(S).length;
  el.innerHTML = '<div style="max-width:480px;margin:0 auto;">'
    + '<div class="kpi" style="margin-bottom:12px;"><div class="kpi-lbl">Ventes</div><div class="kpi-val">'+sales+'</div></div>'
    + '<div class="kpi" style="margin-bottom:12px;"><div class="kpi-lbl">Articles</div><div class="kpi-val">'+prods+'</div></div>'
    + '<div class="kpi" style="margin-bottom:12px;"><div class="kpi-lbl">Clients</div><div class="kpi-val">'+clients+'</div></div>'
    + '<div class="kpi" style="margin-bottom:16px;"><div class="kpi-lbl">Taille données</div><div class="kpi-val">'+Math.round(size/1024)+' KB</div></div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;">'
    + '<button class="btn-g" onclick="exportBackup()">💾 Exporter backup</button>'
    + '<button class="btn-o" onclick="document.getElementById(\'importFile\').click()">📂 Importer backup</button>'
    + '</div>'
    + '<input type="file" id="importFile" accept=".json" style="display:none" onchange="importBackup(this)">'
    + '</div>';
}

function renderSet(){
  var s = S.settings;
  var el = document.getElementById('settingsBody'); if(!el) return;
  function setV(id, val){ var e=document.getElementById(id); if(e) e.value=val; }
  function setC(id, val){ var e=document.getElementById(id); if(e) e.checked=val; }
  setV('s-biz', s.bizname||'');
  setV('s-lang', s.language||'fr');
  setV('set-cur', s.currency||'HTG');
  setV('s-tax', s.tax||0);
  setV('s-msg', s.receiptmsg||'');
  var tog = function(id, key){ var e=document.getElementById(id); if(e){ e.classList.toggle('on', !!s[key]); } };
  tog('tog-rec','showReceipt'); tog('tog-tax','taxEnabled');
  tog('tog-dk','darkMode'); tog('tog-snd','soundEnabled');
  tog('tog-autop','autoPrint');
  // Pèmisyon propriétaire
  var ownerSec = document.getElementById('owner-sec');
  if(ownerSec) ownerSec.style.display = can('settings') ? '' : 'none';
}

function selPlanLocal(el, plan){
  if(!can('settings')){notif('Accès réservé au propriétaire.','err');return;}
  document.querySelectorAll('.plan-card').forEach(function(c){ c.classList.remove('sel'); });
  el.classList.add('sel');
  S.selectedPlan = plan;
  S.selPlanId = plan;
}


// ══════════════════════════════════════════════════════════════════
// SISTÈM ALÈT STOCK — 3 NIvo
// 1. Notifikasyon navigatè (Push)
// 2. Bouton WhatsApp direkteman
// 3. Badge wouj + panel nan Back Office
// ══════════════════════════════════════════════════════════════════

// ── Kle pou pa voye menm alèt 2 fwa ──
var STOCK_ALERT_SENT = {};

function checkLowStockNotif(){
  if(!S.products || !S.products.length) return;

  // Jwenn atik ki ba oswa vid (pa 999=illimité)
  var epuise  = S.products.filter(function(p){ return p.stock !== 999 && p.stock === 0; });
  var bas     = S.products.filter(function(p){ return p.stock !== 999 && p.stock > 0 && p.stock <= (p.lowStock||5); });
  var total   = epuise.length + bas.length;

  if(!total) return;

  // ── NIvo 3: Badge wouj nan Back Office btn ──
  updateStockBadge(epuise.length, bas.length);

  // ── NIvo 3: Panel alèt nan BO (si ouvert) ──
  updateBOStockPanel(epuise, bas);

  // ── NIvo 1: Notif navigatè ──
  var alertKey = epuise.map(function(p){return p.id;}).join(',') + bas.map(function(p){return p.id;}).join(',');
  if(STOCK_ALERT_SENT[alertKey]) return; // pa voye 2 fwa menm alèt
  STOCK_ALERT_SENT[alertKey] = true;

  if('Notification' in window && Notification.permission === 'granted'){
    var msg = '';
    if(epuise.length) msg += epuise.length + ' article(s) ÉPUISÉ(S): ' + epuise.map(function(p){return p.name;}).slice(0,3).join(', ');
    if(bas.length)    msg += (msg?' · ':'' ) + bas.length + ' article(s) stock bas: ' + bas.map(function(p){return p.name+' ('+p.stock+' restant)';}).slice(0,3).join(', ');

    try {
      new Notification('⚠️ Konektem — Alèt Stock', {
        body: msg,
        icon: '/manifest-icon.png',
        badge: '/manifest-icon.png',
        tag: 'stock-alert',
        requireInteraction: true  // Rete jiskaske moun a li
      });
    } catch(e) {}
  }

  // ── NIvo 1b: Voye notif via Service Worker (fonksyone lè app fèmen) ──
  if('serviceWorker' in navigator && navigator.serviceWorker.controller){
    navigator.serviceWorker.controller.postMessage({
      type: 'STOCK_ALERT',
      epuise: epuise.map(function(p){return p.name;}),
      bas: bas.map(function(p){return p.name + ' (' + p.stock + ')';})
    });
  }
}

// ── Badge wouj sou bouton Back Office ──
function updateStockBadge(nEpuise, nBas){
  var boBtn = document.getElementById('bo-btn');
  if(!boBtn) return;

  // Retire vye badge
  var old = document.getElementById('stock-badge');
  if(old) old.remove();

  if(!nEpuise && !nBas) return;

  var badge = document.createElement('div');
  badge.id = 'stock-badge';
  badge.style.cssText = 'position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;'
    + 'background:#ef4444;color:#fff;border-radius:10px;font-size:10px;font-weight:800;'
    + 'display:flex;align-items:center;justify-content:center;padding:0 4px;'
    + 'box-shadow:0 2px 6px rgba(239,68,68,.5);border:2px solid var(--bg);z-index:10;';
  badge.textContent = nEpuise + nBas;
  badge.title = nEpuise + ' épuisé(s), ' + nBas + ' stock bas';

  boBtn.style.position = 'relative';
  boBtn.appendChild(badge);
}

// ── Panel stock alèt nan Back Office ──
function updateBOStockPanel(epuise, bas){
  var panel = document.getElementById('bo-stock-alert');
  if(!panel) return;

  if(!epuise.length && !bas.length){
    panel.style.display = 'none';
    return;
  }

  panel.style.display = 'block';
  var html = '';

  if(epuise.length){
    html += '<div style="margin-bottom:10px;">'
      + '<div style="font-size:12px;font-weight:800;color:#ef4444;margin-bottom:6px;">🔴 ÉPUISÉ — ' + epuise.length + ' article(s)</div>'
      + epuise.map(function(p){
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;'
            + 'background:rgba(239,68,68,.08);border:1px solid rgba(239,68,68,.2);border-radius:6px;margin-bottom:4px;">'
            + '<span style="font-size:13px;font-weight:600;">' + p.name + '</span>'
            + '<span style="font-size:11px;color:#ef4444;font-weight:800;">Stock: 0</span></div>';
        }).join('')
      + '</div>';
  }

  if(bas.length){
    html += '<div>'
      + '<div style="font-size:12px;font-weight:800;color:#f59e0b;margin-bottom:6px;">🟡 STOCK BAS — ' + bas.length + ' article(s)</div>'
      + bas.map(function(p){
          var pct = Math.round((p.stock / Math.max(p.lowStock * 2, 1)) * 100);
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;'
            + 'background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.2);border-radius:6px;margin-bottom:4px;">'
            + '<div><span style="font-size:13px;font-weight:600;">' + p.name + '</span>'
            + '<div style="margin-top:3px;height:4px;background:rgba(255,255,255,.1);border-radius:2px;width:100px;">'
            + '<div style="height:4px;background:#f59e0b;border-radius:2px;width:' + Math.min(pct,100) + '%;"></div></div></div>'
            + '<span style="font-size:12px;color:#f59e0b;font-weight:800;">' + p.stock + ' / min ' + (p.lowStock||5) + '</span></div>';
        }).join('')
      + '</div>';
  }

  // Bouton WhatsApp
  html += buildStockWhatsApp(epuise, bas);

  panel.innerHTML = html;
}

// ── Bouton WhatsApp pou voye alèt stock ──
function buildStockWhatsApp(epuise, bas){
  var bizname = S.settings.bizname || 'Boutique';
  var now = new Date().toLocaleDateString('fr-FR') + ' ' + new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  var msg = '⚠️ *ALÈT STOCK — ' + bizname.toUpperCase() + '*\n';
  msg += '📅 ' + now + '\n\n';

  if(epuise.length){
    msg += '🔴 *ÉPUISÉ (' + epuise.length + ' atik):*\n';
    epuise.forEach(function(p){ msg += '  • ' + p.name + ' → STOCK = 0\n'; });
    msg += '\n';
  }
  if(bas.length){
    msg += '🟡 *STOCK BAS (' + bas.length + ' atik):*\n';
    bas.forEach(function(p){ msg += '  • ' + p.name + ' → ' + p.stock + ' restant (min: ' + (p.lowStock||5) + ')\n'; });
    msg += '\n';
  }

  msg += '👉 Konekte sou Konektem pou renouvle stock yo.';

  var waUrl = 'https://wa.me/' + (WHATSAPP_NUM||'50948868964') + '?text=' + encodeURIComponent(msg);

  return '<a href="' + waUrl + '" target="_blank" style="display:flex;align-items:center;gap:8px;'
    + 'margin-top:12px;padding:10px 16px;background:#25D366;border-radius:8px;color:#fff;'
    + 'font-weight:800;font-size:13px;text-decoration:none;justify-content:center;">'
    + '📲 Voye alèt stock sou WhatsApp</a>';
}

// ── Mete a jou alèt chak fwa yon vant fèt ──
function checkStockAfterSale(){
  var epuise = S.products.filter(function(p){ return p.stock !== 999 && p.stock === 0; });
  var bas    = S.products.filter(function(p){ return p.stock !== 999 && p.stock > 0 && p.stock <= (p.lowStock||5); });

  // Reset key pou alèt ka revoye si nouvo atik epuize
  STOCK_ALERT_SENT = {};

  updateStockBadge(epuise.length, bas.length);
  updateBOStockPanel(epuise, bas);

  // Notif navigatè pou atik ki fenk vin vid
  if(epuise.length || bas.length){
    checkLowStockNotif();
  }
  var recentSale=(S.sales||[])[0];
  if(recentSale){
    recentSale.items.forEach(function(item){
      var product=S.products.find(function(p){return p.id===item.id;});
      if(product&&product.stock!==999&&product.stock<=(product.lowStock||5)){
        sendOwnerPush('low_stock','low-stock:'+recentSale.id+':'+product.id,{
          productName:product.name,
          stock:product.stock
        });
      }
    });
  }
}

// ── Verifikasyon peryodik chak 5 minit ──
setInterval(function(){
  if(document.visibilityState === 'visible' && S.products){
    checkLowStockNotif();
  }
}, 5 * 60 * 1000);


// ══════════════════════════════════════════════════════════════════
// SISTÈM PLIZYÈ BIZNIS (Multi-Business) + SYNC KONPLÈ
// ══════════════════════════════════════════════════════════════════

var CURRENT_BIZ_ID = null;  // ID biznis aktif la

// ── Jwenn email kont ──
function getOwnerEmail(){
  return getCurrentUserEmail();
}

// ── Chaje lis biznis propriétaire a depi Supabase ──
function loadUserBusinesses(callback){
  if(!AUTH_USER_ID){if(callback)callback([]);return;}
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/team_members?select=business_id,role&user_id=eq.'
    +encodeURIComponent(AUTH_USER_ID)+'&active=eq.true')
  .then(function(response){if(!response.ok)throw new Error('Chargement des boutiques impossible.');return response.json();})
  .then(function(members){
    if(!members.length){if(callback)callback([]);return;}
    var roles={};members.forEach(function(member){roles[member.business_id]=member.role;});
    var ids=members.map(function(member){return member.business_id;}).join(',');
    return appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_businesses?id=in.('+encodeURIComponent(ids)+')&order=created_at.asc')
      .then(function(response){if(!response.ok)throw new Error('Chargement des boutiques impossible.');return response.json();})
      .then(function(businesses){
        if(callback)callback((businesses||[]).map(function(business){
          business.memberRole=roles[business.id];return business;
        }));
      });
  }).catch(function(error){console.error('[Business] Load failed:',error.message);if(callback)callback([]);});
}

// ── Kreye yon nouvo biznis nan Supabase ──
function createBusinessInCloud(bizData, callback){
  if(!AUTH_USER_ID||!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.role!=='owner'){
    notif('Seul le propriétaire peut créer une autre boutique.','err');return;
  }
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/rpc/create_business',{
    method:'POST',
    body:JSON.stringify({
      p_bizname:bizData.bizname,
      p_secteur:bizData.secteur||'marche',
      p_currency:bizData.currency||'HTG'
    })
  }).then(function(response){
    return response.text().then(function(body){
      if(!response.ok)throw new Error(body||'Création de la boutique impossible.');
      return body?JSON.parse(body):'';
    });
  }).then(function(businessId){
    if(!businessId)throw new Error('Identifiant de boutique invalide.');
    notif('✅ ' + bizData.bizname + ' créé!', 'ok');
    if(callback) callback({id:businessId,bizname:bizData.bizname});
  }).catch(function(error){notif('Erreur création boutique: '+error.message,'err');});
}

function deleteBusinessInCloud(bizId){
  if(!bizId||!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.role!=='owner'){
    notif('Seul le propriétaire peut supprimer une boutique.','err');return;
  }
  if(!confirm('Supprimer définitivement cette boutique et toutes ses données ?')){
    return;
  }
  notif('🗑️ Suppression...', 'inf');
  appSupabaseFetch(SUPA_URL_APP+'/rest/v1/rpc/delete_business',{
    method:'POST',
    body:JSON.stringify({p_business_id:bizId})
  }).then(function(response){
    return response.text().then(function(body){
      if(!response.ok){
        var message=body||'Suppression de la boutique impossible.';
        try{var parsed=JSON.parse(body);message=parsed.message||parsed.error||message;}catch(error){}
        if(response.status===404){
          throw new Error('Fonction delete_business absente. Appliquez d’abord supabase-team-access-migration.sql dans Supabase.');
        }
        throw new Error(message);
      }
      return body;
    });
  }).then(function(){
    try{localStorage.removeItem(businessCacheKey(AUTH_USER_ID,bizId));}catch(error){}
    localStorage.removeItem('konektem_current_biz');
    notif('✅ Boutique supprimée.','ok');
    var mov=document.getElementById('bizSwitchMov');if(mov)mov.remove();
    bootstrapMembership().then(function(member){
      if(!member){
        quitterSession();
        return;
      }
      pullBizFromCloud(member.business_id,function(ok){
        if(!ok)return;
        renderProds();renderCatBar();renderRecu();updateTopbar();
      });
    }).catch(function(error){notif('❌ '+error.message,'err');});
  }).catch(function(error){notif('❌ '+error.message,'err');});
}

// ── Chanje biznis aktif ──
function switchBusiness(bizId, bizData){
  if(!bizId){notif('Boutique invalide.','err');return;}

  notif('🔄 Chargement...', 'inf');
  syncProductsToCloud();
  localStorage.setItem('konektem_current_biz',bizId);
  bootstrapMembership().then(function(member){
    if(!member||member.business_id!==bizId)throw new Error('Vous ne faites pas partie de cette boutique.');
    return new Promise(function(resolve,reject){
      pullBizFromCloud(bizId,function(ok){if(ok)resolve();else reject(new Error('Chargement des données boutique impossible.'));});
    });
  }).then(function(){
    renderProds();renderCatBar();renderRecu();updateTopbar();
    notif('✅ Boutique: '+(S.settings.bizname||bizId)+' — chargée.','ok');
    closeMov('bizSwitchMov');
  }).catch(function(error){
    console.error('[Business] Switch failed:',error.message);
    notif('❌ '+error.message,'err');
  });
}

// ── Tire done yon biznis depi cloud ──
function pullBizFromCloud(bizId, callback){
  if(!CURRENT_MEMBERSHIP||CURRENT_MEMBERSHIP.business_id!==bizId){if(callback)callback(false);return;}
  var since = new Date(Date.now() - 30*86400000).toISOString();
  Promise.all([
    appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_products?business_id=eq.'+encodeURIComponent(bizId))
      .then(function(response){if(!response.ok)throw new Error('Products '+response.status);return response.json();}),
    appSupabaseFetch(SUPA_URL_APP+'/rest/v1/konektem_sales?business_id=eq.'+encodeURIComponent(bizId)
      +'&date=gte.'+since+'&order=date.desc&limit=500')
      .then(function(response){if(!response.ok)throw new Error('Sales '+response.status);return response.json();})
  ]).then(function(results){
    var prods=results[0],sales=results[1];
    S.products=(prods||[]).map(function(p){
      return {id:p.id,name:p.name,price:p.price||0,cost:p.cost||0,stock:p.stock||0,
        lowStock:p.low_stock||5,category:p.category||'',barcode:p.barcode||'',
        img:p.img||'',source:p.source||'manual',updatedAt:p.updated_at||''};
    });
    S.sales=(sales||[]).map(function(s){
      return {id:s.id,num:s.num,date:s.date,items:s.items||[],subtotal:s.subtotal||0,
        discount:s.discount||0,tax:s.tax||0,total:s.total||0,method:s.method,
        cashier:s.cashier,cashierRole:s.cashier_role,cashierUserId:s.cashier_user_id,
        cashierName:s.cashier_name,clientNom:s.client_nom,clientTel:s.client_tel,
        isRetour:s.is_retour||false,rembourse:s.rembourse||false,locked:true,syncPending:false};
    });
    save();
    if(callback) callback(true);
  })
  .catch(function(error){console.warn('[Business] Pull failed:',error.message);if(callback)callback(false);});
}

// ── Ouvri modal "Changer de boutique" ──
function showBizSwitchModal(){
  var old = document.getElementById('bizSwitchMov');
  if(old) old.remove();

  var mov = document.createElement('div');
  mov.id = 'bizSwitchMov'; mov.className = 'mov show';
  mov.style.zIndex = '2000';
  mov.addEventListener('click', function(e){ if(e.target===mov) mov.remove(); });

  var inner = document.createElement('div');
  inner.className = 'modal'; inner.style.maxWidth = '480px';
  inner.style.maxHeight = '80vh'; inner.style.overflowY = 'auto';

  var title = document.createElement('h3');
  title.style.marginBottom = '4px';
  title.textContent = '🏪 Mes Boutiques';
  inner.appendChild(title);

  var sub = document.createElement('div');
  sub.style.cssText = 'font-size:12px;color:var(--text3);margin-bottom:16px;';
  sub.textContent = 'Choisissez ou créez une boutique';
  inner.appendChild(sub);

  var listDiv = document.createElement('div');
  listDiv.id = 'biz-list';
  listDiv.style.cssText = 'margin-bottom:16px;min-height:60px;';
  listDiv.innerHTML = '<div style="text-align:center;color:var(--text3);padding:20px;">⏳ Chargement...</div>';
  inner.appendChild(listDiv);

  var btnNew = document.createElement('button');
  btnNew.className = 'btn-g';
  btnNew.style.cssText = 'width:100%;margin-bottom:8px;';
  btnNew.textContent = '+ Créer une nouvelle boutique';
  btnNew.onclick = showNewBizForm;
  inner.appendChild(btnNew);

  var footer = document.createElement('div'); footer.className = 'mfooter';
  var btnC = document.createElement('button'); btnC.className = 'btn-cancel';
  btnC.textContent = 'Fermer';
  btnC.onclick = function(){ mov.remove(); };
  footer.appendChild(btnC); inner.appendChild(footer);
  mov.appendChild(inner);
  document.body.appendChild(mov);

  // Chaje lis boutik yo
  loadUserBusinesses(function(bizList){
    listDiv.innerHTML = '';
    var activeBizId = CURRENT_BIZ_ID || S.settings.businessId;

    var SECTOR_ICO = {
      marche:'🛒', pharmacie:'💊', electronique:'📱', restaurant:'🍽️',
      store:'👗', quincaillerie:'🔧', depot:'🏭', salon:'✂️', service:'🛠️'
    };

    // Si pa gen biznis nan cloud, ajoute aktyèl la
    if(!bizList.length){
      bizList = [{ id: S.settings.businessId, bizname: S.settings.bizname||'Ma boutique',
                   secteur: S.settings.sector, plan: S.settings.plan||'trial',
                   memberRole: CURRENT_MEMBERSHIP&&CURRENT_MEMBERSHIP.role }];
    } else {
      // Ajoute biznis lokal si pa nan lis cloud
      var inList = bizList.some(function(b){ return b.id === S.settings.businessId; });
      if(!inList){
        bizList.unshift({ id: S.settings.businessId, bizname: S.settings.bizname||'Ma boutique',
                          secteur: S.settings.sector, plan: S.settings.plan||'trial', memberRole: CURRENT_MEMBERSHIP&&CURRENT_MEMBERSHIP.role });
      }
    }

    bizList.forEach(function(b){
      var isActive = b.id === activeBizId;
      var card = document.createElement('div');
      card.style.cssText = 'display:flex;align-items:center;gap:12px;padding:14px;border-radius:10px;'
        + 'border:2px solid ' + (isActive ? 'var(--accent)' : 'var(--border)') + ';'
        + 'background:' + (isActive ? 'rgba(34,197,94,.08)' : 'var(--bg)') + ';'
        + 'margin-bottom:8px;cursor:' + (isActive ? 'default' : 'pointer') + ';'
        + 'transition:all .15s;';

      var ico = document.createElement('div');
      ico.style.fontSize = '28px';
      ico.textContent = SECTOR_ICO[b.secteur] || '🏪';

      var info = document.createElement('div');
      info.style.flex = '1';

      var nameEl = document.createElement('div');
      nameEl.style.cssText = 'font-weight:700;font-size:14px;display:flex;align-items:center;gap:6px;';
      nameEl.textContent = b.bizname || '—';

      if(isActive){
        var activeDot = document.createElement('span');
        activeDot.style.cssText = 'font-size:10px;color:var(--accent);font-weight:600;';
        activeDot.textContent = '● Actif';
        nameEl.appendChild(activeDot);
      }

      var secEl = document.createElement('div');
      secEl.style.cssText = 'font-size:11px;color:var(--text3);text-transform:capitalize;margin-top:2px;';
      secEl.textContent = b.secteur || '';

      info.appendChild(nameEl);
      info.appendChild(secEl);

      var badge = document.createElement('span');
      badge.style.cssText = b.plan === 'premium'
        ? 'background:#f59e0b;color:#000;padding:3px 9px;border-radius:10px;font-size:11px;font-weight:800;'
        : 'background:rgba(255,255,255,.1);color:var(--text3);padding:3px 9px;border-radius:10px;font-size:11px;';
      badge.textContent = b.plan === 'premium' ? '⭐ Premium' : 'Trial';

      card.appendChild(ico);
      card.appendChild(info);
      card.appendChild(badge);

      if(b.memberRole==='owner'){
        var deleteBtn=document.createElement('button');
        deleteBtn.type='button';
        deleteBtn.className='abt del';
        deleteBtn.textContent='Supprimer';
        deleteBtn.title='Supprimer cette boutique';
        deleteBtn.onclick=function(event){
          event.stopPropagation();
          deleteBusinessInCloud(b.id);
        };
        card.appendChild(deleteBtn);
      }

      // Si pa aktif — ajoute click pou chanje
      if(!isActive){
        (function(bizId, bizData){
          card.addEventListener('click', function(){
            // Vizyèlman montre loading
            card.style.opacity = '0.6';
            card.style.pointerEvents = 'none';
            switchBusiness(bizId, bizData);
            setTimeout(function(){ mov.remove(); }, 500);
          });
          card.addEventListener('mouseenter', function(){
            card.style.borderColor = 'var(--accent)';
            card.style.background = 'rgba(34,197,94,.04)';
          });
          card.addEventListener('mouseleave', function(){
            card.style.borderColor = 'var(--border)';
            card.style.background = 'var(--bg)';
          });
        })(b.id, b);
      }

      listDiv.appendChild(card);
    });
  });
}


function renderBizCard(b, isActive){
  var SECTOR_ICO = {
    marche:'🛒', pharmacie:'💊', electronique:'📱', restaurant:'🍽️',
    store:'👗', quincaillerie:'🔧', depot:'🏭', salon:'✂️', service:'🛠️'
  };
  var ico = SECTOR_ICO[b.secteur] || '🏪';
  var planBadge = b.plan === 'premium'
    ? '<span style="background:#f59e0b;color:#000;padding:2px 7px;border-radius:10px;font-size:10px;font-weight:800;">⭐ Premium</span>'
    : '<span style="background:rgba(255,255,255,.1);color:var(--text3);padding:2px 7px;border-radius:10px;font-size:10px;">Trial</span>';

  return '<div style="display:flex;align-items:center;gap:12px;padding:12px;border-radius:10px;'
    + 'border:2px solid ' + (isActive ? 'var(--accent)' : 'var(--border)') + ';'
    + 'background:' + (isActive ? 'rgba(34,197,94,.08)' : 'var(--bg)') + ';'
    + 'margin-bottom:8px;cursor:' + (isActive ? 'default' : 'pointer') + ';"'
    + (isActive ? '' : ' onclick="switchBusiness(\'' + b.id + '\')"') + '>'
    + '<div style="font-size:28px;">' + ico + '</div>'
    + '<div style="flex:1;">'
    + '<div style="font-weight:700;font-size:14px;">' + b.bizname
    + (isActive ? ' <span style="font-size:10px;color:var(--accent);">● Actif</span>' : '') + '</div>'
    + '<div style="font-size:11px;color:var(--text3);text-transform:capitalize;">' + (b.secteur||'') + '</div>'
    + '</div>' + planBadge + '</div>';
}

// ── Formulè pou kreye yon nouvo biznis ──
function showNewBizForm(){
  var listDiv = document.getElementById('biz-list');
  if(!listDiv) return;

  listDiv.innerHTML = '<div style="background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:16px;">'
    + '<div style="font-size:14px;font-weight:700;margin-bottom:12px;">🏪 Nouvelle boutique</div>'
    + '<div class="fg"><label class="flbl">Nom de la boutique</label>'
    + '<input class="finp" id="nb-name" placeholder="Ex: Restaurant Chez Marie"></div>'
    + '<div class="fg"><label class="flbl">Secteur</label>'
    + '<select class="fsel" id="nb-sector">'
    + '<option value="marche">🛒 Marché / Épicerie</option>'
    + '<option value="pharmacie">💊 Pharmacie</option>'
    + '<option value="restaurant">🍽️ Restaurant</option>'
    + '<option value="electronique">📱 Électronique</option>'
    + '<option value="store">👗 Boutique / Mode</option>'
    + '<option value="quincaillerie">🔧 Quincaillerie</option>'
    + '<option value="depot">🏭 Dépôt / Grossiste</option>'
    + '<option value="salon">✂️ Salon / Beauté</option>'
    + '<option value="service">🛠️ Services</option>'
    + '</select></div>'
    + '<div style="display:flex;gap:8px;margin-top:12px;">'
    + '<button class="btn-cancel" style="flex:1;" onclick="showBizSwitchModal()">Annuler</button>'
    + '<button class="btn-g" style="flex:2;" onclick="createNewBusiness()">✅ Créer</button>'
    + '</div></div>';
}

function createNewBusiness(){
  var name = (document.getElementById('nb-name')||{}).value;
  var sector = (document.getElementById('nb-sector')||{}).value;
  if(!name || !name.trim()){ notif('Nom obligatoire','err'); return; }

  var newBizId = '';
  var newBiz = {
    id: newBizId, bizname: name.trim(), secteur: sector,
    settings:{ bizname: name.trim(), sector: sector, businessId: newBizId,
               plan:'trial', trialStart: new Date().toISOString(),
               currency:'HTG', onboardingDone: true }
  };

  save();

  // Kreye nan Supabase
  createBusinessInCloud(newBiz,function(created){
    newBizId=created.id;
    localStorage.setItem('konektem_current_biz', newBizId);
    bootstrapMembership().then(function(member){
      if(!member||member.business_id!==newBizId)throw new Error('Rôle de propriétaire introuvable.');
      S.settings.sector=sector;
      S.settings.onboardingDone=true;
      S.categories=SECTOR_CATS[sector]||['Général'];
      S.products=(SECTOR_SEEDS[sector]||SECTOR_SEEDS.marche).map(function(p){
        return Object.assign({id:uid(),img:'',barcode:'',source:'manual'},p);
      });
      save();renderProds();renderCatBar();updateTopbar();
      var mov=document.getElementById('bizSwitchMov');if(mov)mov.remove();
    }).catch(function(error){notif('❌ '+error.message,'err');});
  });
}

// ══════════════════════════════════════════════════════════════════
// SISTÈM SIPÒ — BOUTON SOS + RAPÒ PWOBLÈM
// ══════════════════════════════════════════════════════════════════

var SOS_CATEGORIES = [
  { id:'tech',    ico:'⚙️',  label:'Problème technique',     desc:'App pa mache, pa ka konekte, lentè' },
  { id:'peman',   ico:'💳',  label:'Problème de paiement',   desc:'MonCash, activation, abonnement' },
  { id:'compte',  ico:'👤',  label:'Problème de compte',     desc:'Pa ka konekte, modpas, done' },
  { id:'stock',   ico:'📦',  label:'Problème de stock',      desc:'Done pèdi, sync pa mache' },
  { id:'autre',   ico:'💬',  label:'Autre demande',          desc:'Suggestion, question, lòt' }
];

function showSosModal(){
  var old = document.getElementById('sosMov'); if(old) old.remove();
  var mov = document.createElement('div');
  mov.id = 'sosMov'; mov.className = 'mov show'; mov.style.zIndex = '3500';

  var inner = document.createElement('div');
  inner.className = 'modal'; inner.style.maxWidth = '460px';

  // Header
  inner.innerHTML = '<div style="text-align:center;margin-bottom:16px;">'
    + '<div style="font-size:40px;margin-bottom:8px;">🆘</div>'
    + '<h3 style="margin:0 0 4px;">Besoin d\'aide ?</h3>'
    + '<div style="font-size:12px;color:var(--text3);">Décrivez votre problème — nous répondons en moins de 24h</div>'
    + '</div>'
    // Info kliyan (otomatik)
    + '<div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-bottom:14px;font-size:12px;color:var(--text3);">'
    + '📋 <strong style="color:var(--text);">' + (S.settings.bizname||'Boutique') + '</strong>'
    + ' · ' + (S.settings.sector||'') + ' · Plan: ' + (S.settings.plan||'trial')
    + '</div>'
    // Kategori pwoblèm
    + '<div style="font-size:12px;font-weight:700;color:var(--text3);margin-bottom:8px;">TYPE DE PROBLÈME</div>'
    + '<div id="sos-cats" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:14px;">'
    + SOS_CATEGORIES.map(function(c){
        return '<div class="sos-cat" data-id="'+c.id+'" onclick="selectSosCat(this,\''+c.id+'\')"'
          + ' style="border:1.5px solid var(--border);border-radius:8px;padding:10px;cursor:pointer;'
          + 'background:var(--bg);transition:all .15s;">'
          + '<div style="font-size:18px;margin-bottom:4px;">'+c.ico+'</div>'
          + '<div style="font-size:12px;font-weight:700;">'+c.label+'</div>'
          + '<div style="font-size:10px;color:var(--text3);margin-top:2px;">'+c.desc+'</div>'
          + '</div>';
      }).join('')
    + '</div>'
    // Deskripsyon
    + '<div class="fg"><label class="flbl">Décrivez le problème</label>'
    + '<textarea id="sos-msg" class="finp" rows="3" style="resize:none;" '
    + 'placeholder="Ex: Lè map klike sou btn Vente, anyen pa pase..."></textarea></div>'
    // Nivo ijans
    + '<div class="fg"><label class="flbl">Niveau d\'urgence</label>'
    + '<select id="sos-urgence" class="fsel">'
    + '<option value="normal">🟢 Normal — Pa prese</option>'
    + '<option value="urgent">🟡 Urgent — Biznis afekte</option>'
    + '<option value="critique">🔴 Critique — App pa fonksyone ditou</option>'
    + '</select></div>'
    // Aksyon
    + '<div id="sos-footer" class="mfooter"></div>';

  // Boutons
  var footer = inner.querySelector('#sos-footer');
  var btnC = document.createElement('button');
  btnC.className = 'btn-cancel'; btnC.textContent = 'Fermer';
  btnC.onclick = function(){ mov.remove(); };

  var btnWA = document.createElement('button');
  btnWA.className = 'btn-g';
  btnWA.style.cssText = 'background:#25D366;flex:2;';
  btnWA.innerHTML = '📲 Envoyer via WhatsApp';
  btnWA.onclick = function(){ sosSendWhatsApp(); };

  var btnSupa = document.createElement('button');
  btnSupa.className = 'btn-o';
  btnSupa.style.flex = '1';
  btnSupa.innerHTML = '📨 Envoyer rapport';
  btnSupa.onclick = function(){ sosSendReport(); };

  footer.appendChild(btnC);
  footer.appendChild(btnSupa);
  footer.appendChild(btnWA);

  mov.appendChild(inner);
  mov.addEventListener('click', function(e){ if(e.target===mov) mov.remove(); });
  document.body.appendChild(mov);

  // Seleksyone premye kategori pa defò
  setTimeout(function(){
    var first = document.querySelector('.sos-cat');
    if(first) selectSosCat(first, 'tech');
  }, 100);
}

var _sosCatSelected = 'tech';
function selectSosCat(el, catId){
  _sosCatSelected = catId;
  document.querySelectorAll('.sos-cat').forEach(function(c){
    c.style.borderColor = 'var(--border)';
    c.style.background  = 'var(--bg)';
  });
  el.style.borderColor = 'var(--accent)';
  el.style.background  = 'rgba(34,197,94,.08)';
}

function buildSosMessage(){
  var cat     = SOS_CATEGORIES.find(function(c){ return c.id===_sosCatSelected; }) || SOS_CATEGORIES[0];
  var msg     = (document.getElementById('sos-msg')||{}).value || '';
  var urgence = (document.getElementById('sos-urgence')||{}).value || 'normal';
  var urgIco  = urgence==='critique'?'🔴':urgence==='urgent'?'🟡':'🟢';
  var now     = new Date().toLocaleDateString('fr-FR') + ' ' + new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});

  // Info teknik otomatik
  var techInfo = [
    'Navigateur: ' + navigator.userAgent.split(' ').slice(-2).join(' '),
    'Plateforme: ' + (navigator.platform||'?'),
    'En ligne: ' + (navigator.onLine ? 'Oui' : 'NON ❌'),
    'Plan: ' + (S.settings.plan||'trial'),
    'Articles: ' + (S.products||[]).length,
    'Ventes: ' + (S.sales||[]).length
  ].join(' | ');

  return '*🆘 SUPPORT KONEKTEM*\n'
    + '━━━━━━━━━━━━━━━━\n'
    + '🏪 *Boutique:* ' + (S.settings.bizname||'?') + '\n'
    + '📧 *Email:* ' + (getSyncEmail()||'?') + '\n'
    + '📅 *Date:* ' + now + '\n'
    + '━━━━━━━━━━━━━━━━\n'
    + cat.ico + ' *Catégorie:* ' + cat.label + '\n'
    + urgIco + ' *Urgence:* ' + urgence.toUpperCase() + '\n'
    + '━━━━━━━━━━━━━━━━\n'
    + '*Description:*\n' + (msg||'(Aucune description)') + '\n'
    + '━━━━━━━━━━━━━━━━\n'
    + '🔧 *Info technique:*\n' + techInfo;
}

function sosSendWhatsApp(){
  var msg = buildSosMessage();
  if(!msg){ notif('Décrivez le problème','err'); return; }
  var url = 'https://wa.me/' + (WHATSAPP_NUM||'50948868964') + '?text=' + encodeURIComponent(msg);
  window.open(url, '_blank');
  notif('📲 WhatsApp ouvert — envoyez le message!', 'ok');
}

function sosSendReport(){
  var msgEl = document.getElementById('sos-msg');
  var msg   = msgEl ? msgEl.value.trim() : '';
  if(!msg){ notif('Décrivez le problème d\'abord','err'); if(msgEl) msgEl.focus(); return; }

  var cat     = SOS_CATEGORIES.find(function(c){ return c.id===_sosCatSelected; })||SOS_CATEGORIES[0];
  var urgence = (document.getElementById('sos-urgence')||{}).value||'normal';
  var email   = getSyncEmail();

  // Sove rapò a menm kote ak lòt tickets pou admin toujou wè li.
  appSupabaseFetch(SUPA_URL_APP + '/rest/v1/konektem_support', {
    method: 'POST',
    headers:{'Prefer':'return=minimal'},
    body: JSON.stringify({
      type:       'support_ticket',
      email:       email,
      customer_name: S.settings.bizname || email,
      bizname:     S.settings.bizname || '',
      message:     msg,
      status:      'ouvert',
      priority:    urgence === 'critique' || urgence === 'urgent' ? 'urgent' : 'normal',
      admin_note:  'Catégorie: '+cat.label+' | Plan: '+(S.settings.plan||'trial')+' | Articles: '+(S.products||[]).length+' | Ventes: '+(S.sales||[]).length,
      created_at:  new Date().toISOString()
    })
  })
  .then(function(r){
    if(r.ok || r.status === 201){
      notif('✅ Ticket support envoyé! Nou pral reponn ou.', 'ok');
      var mov = document.getElementById('sosMov'); if(mov) mov.remove();
    } else {
      notif('Erreur envoi — essayez WhatsApp', 'err');
    }
  })
  .catch(function(){
    notif('Hors ligne — utilisez WhatsApp', 'err');
  });
}


// ══════════════════════════════════════════════════════════════
// PRESENCE + SUPPORT — Monitoring an tan reyèl
// ══════════════════════════════════════════════════════════════

// ── Voye presence chak 60 segonn ──
function sendPresence(){
  var email = getOwnerEmail();
  if(!email) return;

  // Kalkile vant jodi a
  var today = new Date().toDateString();
  var todaySales = (S.sales||[]).filter(function(s){
    return new Date(s.date).toDateString() === today;
  });
  var todayRevenue = todaySales.reduce(function(a,s){ return a+s.total; }, 0);

  appSupabaseFetch(SUPA_URL_APP + '/rest/v1/konektem_presence?on_conflict=email', {
    method: 'POST',
    headers:{
      'Prefer': 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify({
      email:         email,
      bizname:       S.settings.bizname || '',
      secteur:       S.settings.sector  || '',
      plan:          S.settings.plan    || 'trial',
      last_seen:     new Date().toISOString(),
      app_version:   document.querySelector('meta[name="version"]')
                       ? document.querySelector('meta[name="version"]').content : '?',
      device_info:   navigator.userAgent.substring(0,100),
      business_id:   S.settings.businessId || '',
      is_online:     true,
      ventes_today:  todaySales.length,
      revenue_today: todayRevenue
    })
  }).catch(function(){});
}

// ── Marke offline lè fenmen paj ──
function sendOffline(){
  var email = getOwnerEmail();
  if(!email) return;
  var data = JSON.stringify({ email: email, is_online: false, last_seen: new Date().toISOString() });
  appSupabaseFetch(
    SUPA_URL_APP + '/rest/v1/konektem_presence?email=eq.' + encodeURIComponent(email),
    {method:'PATCH',keepalive:true,headers:{'Prefer':'return=minimal'},body:data}
  ).catch(function(error){console.warn('[Presence] Could not mark offline:',error.message);});
}

// Demare presence tracking lè app louvri
window.addEventListener('beforeunload', sendOffline);
document.addEventListener('visibilitychange', function(){
  if(document.visibilityState === 'hidden') sendOffline();
  else sendPresence();
});

// ── Modal SOS / Rapòte yon pwoblèm ──
function showSupportModal(){
  var old = document.getElementById('supportMov');
  if(old) old.remove();

  var mov = document.createElement('div');
  mov.id = 'supportMov'; mov.className = 'mov show';
  mov.style.zIndex = '3000';

  var inner = document.createElement('div');
  inner.className = 'modal'; inner.style.maxWidth = '440px';

  var email = getOwnerEmail();
  var bizname = S.settings.bizname || '';

  inner.innerHTML =
    '<div style="text-align:center;margin-bottom:16px;">'
    + '<div style="font-size:40px;margin-bottom:8px;">🆘</div>'
    + '<h3 style="margin:0 0 4px;">Support Konektem</h3>'
    + '<div style="font-size:12px;color:var(--text3);">Notre équipe répond sous 30 minutes</div>'
    + '</div>'

    + '<div class="fg"><label class="flbl">Type de problème</label>'
    + '<select class="fsel" id="sup-type">'
    + '<option value="technique">🔧 Problème technique (app ne charge pas...)</option>'
    + '<option value="paiement">💳 Problème de paiement / abonnement</option>'
    + '<option value="stock">📦 Problème de stock / données</option>'
    + '<option value="sync">📱 Problème de synchronisation</option>'
    + '<option value="autre">💬 Autre</option>'
    + '</select></div>'

    + '<div class="fg"><label class="flbl">Décrivez le problème</label>'
    + '<textarea class="finp" id="sup-msg" rows="4" placeholder="Ex: Le bouton Continuer ne répond pas depuis ce matin..." '
    + 'style="resize:vertical;min-height:90px;"></textarea></div>'

    + '<div id="sup-footer" class="mfooter"></div>';

  mov.appendChild(inner);
  mov.addEventListener('click', function(e){ if(e.target===mov) mov.remove(); });
  document.body.appendChild(mov);

  var btnC = document.createElement('button');
  btnC.className = 'btn-cancel'; btnC.textContent = 'Annuler';
  btnC.onclick = function(){ mov.remove(); };

  var btnS = document.createElement('button');
  btnS.className = 'btn-g'; btnS.textContent = '📤 Envoyer';
  btnS.onclick = function(){
    var type = document.getElementById('sup-type').value;
    var msg  = document.getElementById('sup-msg').value.trim();
    if(!msg){ notif('Décrivez le problème svp','err'); return; }

    btnS.disabled = true; btnS.textContent = '⏳ Envoi...';

    // Sove nan Supabase
    appSupabaseFetch(SUPA_URL_APP + '/rest/v1/konektem_support', {
      method: 'POST',
      headers:{'Prefer':'return=minimal'},
      body: JSON.stringify({
        email:    email,
        customer_name: bizname || email,
        bizname:  bizname,
        type:     type,
        message:  msg,
        status:   'ouvert',
        priority: type === 'paiement' ? 'urgent' : 'normal'
      })
    })
    .then(function(r){
      if(!r.ok) throw new Error('Erreur ' + r.status);

      // Voye WhatsApp bay admin
      var typeLabel = {
        technique: '🔧 Technique', paiement: '💳 Paiement',
        stock: '📦 Stock', sync: '📱 Sync', autre: '💬 Autre'
      }[type] || type;

      var waTxt = '🆘 *TICKET SUPPORT — KONEKTEM*\n\n'
        + '👤 *Client:* ' + (bizname||email) + '\n'
        + '📧 *Email:* ' + email + '\n'
        + '🏷️ *Plan:* ' + (S.settings.plan||'trial').toUpperCase() + '\n'
        + '📂 *Type:* ' + typeLabel + '\n'
        + '📅 *Date:* ' + new Date().toLocaleString('fr-FR') + '\n\n'
        + '📝 *Message:*\n' + msg;

      mov.remove();
      notif('✅ Ticket envoyé! Nous vous contactons bientôt.', 'ok');

      // Ouvri WhatsApp pou kliyan wè konfirmasyon
      setTimeout(function(){
        window.open('https://wa.me/' + (WHATSAPP_NUM||'50948868964')
          + '?text=' + encodeURIComponent(waTxt), '_blank');
      }, 800);
    })
    .catch(function(err){
      btnS.disabled = false; btnS.textContent = '📤 Envoyer';
      notif('Erreur envoi: ' + err.message, 'err');
    });
  };

  var footer = document.getElementById('sup-footer');
  footer.appendChild(btnC);
  footer.appendChild(btnS);
}

// Taux de change HTG/USD (opsyonèl — pa kririk)
function fetchExchangeRate(){
  // Fonksyon opsyonèl — pa koz erè si li echwe
  try {
    fetch('https://api.exchangerate-api.com/v4/latest/USD')
      .then(function(r){ return r.json(); })
      .then(function(data){
        if(data && data.rates && data.rates.HTG){
          S.exchangeRate = data.rates.HTG;
          save();
        }
      })
      .catch(function(){}); // silans si offline
  } catch(e) {}
}
