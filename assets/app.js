/* RIMA STORE FF public static frontend — Supabase browser client */
// Supabase is optional for rendering the public landing page. If its CDN is unavailable,
// keep the storefront visible and let protected actions show a temporary connection notice.
const supabaseReady = !!(window.supabase && typeof window.supabase.createClient === 'function');
const storeConfig = window.RIMA_CONFIG || {};
let db = null;
if(supabaseReady && storeConfig.SUPABASE_URL && storeConfig.SUPABASE_ANON_KEY){
    try{
        db = window.supabase.createClient(storeConfig.SUPABASE_URL, storeConfig.SUPABASE_ANON_KEY);
    }catch(error){
        console.error('RIMA STORE: تعذر تهيئة الاتصال، سيبقى التصفح متاحاً.',error);
    }
}
const safeStorage = {
    getItem(key){ try { return window.localStorage.getItem(key); } catch (_) { return null; } },
    setItem(key,value){ try { window.localStorage.setItem(key,value); } catch (_) {} },
    removeItem(key){ try { window.localStorage.removeItem(key); } catch (_) {} }
};
function createStoreId(){
    if(window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID().replace(/-/g,'');
    if(window.crypto && typeof window.crypto.getRandomValues === 'function'){
        const bytes = new Uint8Array(16);
        window.crypto.getRandomValues(bytes);
        return Array.from(bytes, value => value.toString(16).padStart(2,'0')).join('');
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
const $ = (s, root=document) => root.querySelector(s);

// Early, capture-phase touch navigation: works even if later UI setup is delayed.
document.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target:null;
    if(!target)return;
    const account=target.closest('[data-account]');
    const offer=target.closest('[data-offer]');
    const category=target.closest('[data-category-target]');
    let destination='';
    if(account?.dataset.account)destination='#account/'+encodeURIComponent(account.dataset.account);
    else if(offer?.dataset.offer)destination='#offer/'+encodeURIComponent(offer.dataset.offer);
    else if(category?.dataset.categoryTarget&&['girls','boys'].includes(category.dataset.categoryTarget))destination='#'+category.dataset.categoryTarget;
    if(!destination)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(location.hash===destination){
        if(typeof route==='function')route().catch(error=>{console.error(error);toast('تعذر فتح الصفحة، تحقق من الاتصال.');});
    }else{
        location.hash=destination;
    }
},true);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = (v,currency='DH') => Number(v||0).toLocaleString('fr-MA') + ' ' + (currency||'DH');
const profileKey='rima_customer_profile_v1';
const deviceKey='rima_store_device_v1';
let deviceId=safeStorage.getItem(deviceKey);if(!deviceId){deviceId=createStoreId();safeStorage.setItem(deviceKey,deviceId)}
let profile=null;
try {
    profile=JSON.parse(safeStorage.getItem(profileKey)||'null');
} catch (error) {
    console.warn('Saved customer profile is invalid; clearing it.', error);
    safeStorage.removeItem(profileKey);
}
let currentAccount=null;
let pendingDestination=null;
let pendingPaymentMethod=null;
const announcementSeenKey='rima_store_seen_announcements_v2';
const customerNotificationSeenKey='rima_store_seen_customer_notifications_v2';

// Always open the storefront at its home page after a full page re-entry.
// In-site navigation still uses the hash normally without reloading.
try{
    if('scrollRestoration' in history)history.scrollRestoration='manual';
    if(location.hash)history.replaceState(null,'',location.pathname+location.search);
    window.scrollTo(0,0);
}catch(_){}
const hideWelcomeKey='rima_store_hide_welcome_v1';
const versionIntroKey='rima_store_version_intro_v4';
function isWelcomeHidden(){return safeStorage.getItem(hideWelcomeKey)==='1'}
async function showRegisteredVersionIntro(){
    if(!profile?.token)return false;
    const key=versionIntroKey+'_'+String(profile.token);
    if(safeStorage.getItem(key)==='1')return false;
    safeStorage.setItem(key,'1');
    const previous=$('#rimaVersionIntroToast');
    if(previous)previous.remove();
    const notice=document.createElement('section');
    notice.id='rimaVersionIntroToast';
    notice.className='rima-version-intro-toast';
    notice.setAttribute('role','dialog');
    notice.setAttribute('aria-modal','true');
    notice.setAttribute('aria-label','رسالة إصدار جديد من RIMA STORE FF');
    notice.setAttribute('dir','rtl');
    notice.innerHTML='<button type="button" class="rima-version-intro-close" aria-label="إغلاق">×</button><div class="rima-version-intro-content"><span class="rima-version-intro-mark" aria-hidden="true">✦</span><small class="rima-version-intro-brand">RIMA STORE FF · إصدار جديد</small><strong>نتمنى أن يعجبكم آخر إصدار من المتجر</strong><p>طوّرنا تجربتكم بعناية، ونتمنى لكم تصفحاً أسهل وأجمل. شكراً لوجودكم معنا.</p><span class="rima-version-intro-progress" aria-hidden="true"></span></div>';
    document.body.classList.add('rima-version-intro-active');
    document.body.appendChild(notice);
    let timer=window.setTimeout(closeVersionIntro,7000);
    function closeVersionIntro(){
        window.clearTimeout(timer);
        notice.classList.add('rima-version-intro-leaving');
        window.setTimeout(()=>{
            notice.remove();
            document.body.classList.remove('rima-version-intro-active');
        },260);
    }
    notice.querySelector('.rima-version-intro-close').addEventListener('click',closeVersionIntro);
    return true;
}


function getSeenAnnouncements(){try{return new Set(JSON.parse(safeStorage.getItem(announcementSeenKey)||'[]').map(String))}catch(_){return new Set()}}
function saveSeenAnnouncements(ids){safeStorage.setItem(announcementSeenKey,JSON.stringify([...ids].slice(-500)))}
function getSeenCustomerNotifications(){try{return new Set(JSON.parse(safeStorage.getItem(customerNotificationSeenKey)||'[]').map(String))}catch(_){return new Set()}}
function saveSeenCustomerNotifications(ids){safeStorage.setItem(customerNotificationSeenKey,JSON.stringify([...ids].slice(-1000)))}
function markAnnouncementSeen(id){const seen=getSeenAnnouncements();seen.add(String(id));saveSeenAnnouncements(seen)}
function markCustomerNotificationSeen(id){const seen=getSeenCustomerNotifications();seen.add(String(id));saveSeenCustomerNotifications(seen)}
async function fetchStoreAnnouncements(){if(!db||!profile)return [];try{const {data,error}=await db.rpc('get_customer_store_announcements_v1',{p_customer_token:getToken()});if(error)throw error;return Array.isArray(data)?data:(data?[data]:[])}catch(e){console.warn('Store announcements unavailable',e);return []}}

async function combineProofImages(files){
 const list=[...files];if(!list.length)return null;if(list.length>8)throw new Error('يمكنك اختيار 8 صور كحد أقصى.');
 for(const f of list)if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>8*1024*1024)throw new Error('كل صورة يجب أن تكون JPG أو PNG أو WEBP وأقل من 8MB.');
 const bitmaps=[];try{for(const f of list)bitmaps.push(await createImageBitmap(f));const w=900,h=760,g=24,p=28,rows=Math.ceil(bitmaps.length/2),c=document.createElement('canvas');c.width=p*2+2*w+g;c.height=p*2+rows*h+(rows-1)*g;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);bitmaps.forEach((b,n)=>{const col=n%2,row=Math.floor(n/2),xx=p+col*(w+g),yy=p+row*(h+g),z=Math.min(w/b.width,h/b.height),dw=b.width*z,dh=b.height*z;x.fillStyle='#f5f0f8';x.fillRect(xx,yy,w,h);x.drawImage(b,xx+(w-dw)/2,yy+(h-dh)/2,dw,dh);x.strokeStyle='#d7c89b';x.lineWidth=5;x.strokeRect(xx,yy,w,h)});const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(!blob||blob.size>8*1024*1024)throw new Error('حجم الصور المجمعة كبير، اختر صوراً أقل.');return new File([blob],'proof-images.jpg',{type:'image/jpeg'});}finally{bitmaps.forEach(b=>b.close?.())}
}

function toast(msg){
    const t=$('#toast');
    if(!t){console.warn('Toast element is missing:',msg);return}
    t.textContent=String(msg??'');
    t.style.display='block';
    clearTimeout(window.toastTimer);
    window.toastTimer=setTimeout(()=>{t.style.display='none'},3500);
}

let rimaKissClickCount=0;

function showKissSurprise(){
    const previous=$('#rimaKissSurpriseOverlay');
    if(previous)previous.remove();
    clearTimeout(window.rimaKissSurpriseTimer);
    const overlay=document.createElement('section');
    overlay.id='rimaKissSurpriseOverlay';
    overlay.className='rima-welcome-overlay';
    overlay.setAttribute('role','dialog');
    overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-live','polite');
    overlay.setAttribute('dir','rtl');
    overlay.innerHTML=`
        <div class="rima-welcome-card">
            <button class="rima-welcome-close" type="button" aria-label="إغلاق المفاجأة">×</button>
            <div class="rima-welcome-orbit rima-welcome-orbit-one"></div>
            <div class="rima-welcome-orbit rima-welcome-orbit-two"></div>
            <div class="rima-welcome-emblem" aria-hidden="true"><span>👻</span><i>✦</i></div>
            <span class="rima-welcome-kicker">RIMA STORE FF</span>
            <strong class="rima-welcome-brand">SURPRISE ✦</strong>
            <span class="rima-welcome-divider"><i>✦</i></span>
            <strong class="rima-welcome-title">بووووووه 👻</strong>
            <span class="rima-welcome-name">روح اشتري حساب الحين 🙂</span>
            <small class="rima-welcome-subtitle">نورت المتجر، لا تنسى تشوف الحسابات المتوفرة!</small>
            <span class="rima-welcome-bottom-mark" aria-hidden="true">✧　✦　✧</span>
            <span class="rima-welcome-progress" aria-hidden="true"></span>
        </div>`;
    document.body.appendChild(overlay);
    const close=()=>{
        clearTimeout(window.rimaKissSurpriseTimer);
        overlay.classList.add('rima-welcome-leaving');
        setTimeout(()=>overlay.remove(),360);
    };
    overlay.querySelector('.rima-welcome-close').addEventListener('click',close);
    window.rimaKissSurpriseTimer=setTimeout(close,5200);
}

function showKissMessage(messageOverride){
    if(messageOverride){
        let notice=$('#rimaKissNotice');
        if(!notice){
            notice=document.createElement('div');
            notice.id='rimaKissNotice';
            notice.className='rima-kiss-notice';
            notice.setAttribute('role','status');
            notice.setAttribute('aria-live','polite');
            document.body.appendChild(notice);
        }
        notice.textContent=messageOverride;
        notice.classList.remove('rima-kiss-show');
        void notice.offsetWidth;
        notice.classList.add('rima-kiss-show');
        clearTimeout(window.rimaKissTimer);
        window.rimaKissTimer=setTimeout(()=>notice.classList.remove('rima-kiss-show'),3200);
        return;
    }

    rimaKissClickCount++;
    const girl=profile?.gender==='girl';
    const messages=[
        girl?'ماذا تريد يا حبيبتي 🥰 (اضغطي مرة ثانية)':'ماذا تريد يا أسطورتي 🥰 (اضغط مرة ثانية)',
        girl?'همممم ايش بدك حبي 🙃؟؟ (اضغطي مرة ثالثة)':'همممم ايش بدك 🙃؟؟ (اضغط مرة ثالثة)',
        'راح أخيفك في المرة القادمة 😒 (اضغط مرة أخرى)'
    ];

    if(rimaKissClickCount<=3){
        let notice=$('#rimaKissNotice');
        if(!notice){
            notice=document.createElement('div');
            notice.id='rimaKissNotice';
            notice.className='rima-kiss-notice';
            notice.setAttribute('role','status');
            notice.setAttribute('aria-live','polite');
            document.body.appendChild(notice);
        }
        notice.textContent=messages[rimaKissClickCount-1];
        notice.classList.remove('rima-kiss-show');
        void notice.offsetWidth;
        notice.classList.add('rima-kiss-show');
        clearTimeout(window.rimaKissTimer);
        window.rimaKissTimer=setTimeout(()=>notice.classList.remove('rima-kiss-show'),3600);
        return;
    }

    rimaKissClickCount=0;
    const notice=$('#rimaKissNotice');
    if(notice)notice.classList.remove('rima-kiss-show');
    showKissSurprise();
}
function ensureKissCornerButton(){
    let tools=$('#rimaGreetingTools');
    if(tools)return $('#rimaKissCornerButton');
    tools=document.createElement('div');
    tools.id='rimaGreetingTools';
    tools.className='rima-greeting-tools';
    tools.innerHTML='<button id="rimaKissCornerButton" class="rima-kiss-corner-button" type="button" aria-label="عرض الرسالة الترحيبية" title="رسالة صغيرة لك">🫣</button>';
    document.body.appendChild(tools);
    const emoji=$('#rimaKissCornerButton');
    emoji.addEventListener('click',()=>showKissMessage());
    return emoji;
}

function showWelcome(name,isFirstVisit=false,gender=''){
    if(isWelcomeHidden())return;
    const previous=$('#rimaWelcomeToast');
    if(previous)previous.remove();
    clearTimeout(window.rimaWelcomeTimer);
    const safeName=String(name||'').trim().slice(0,24)||'زائرنا';
    const title=isFirstVisit?(gender==='girl'?'مرحباً يا حبيبتي 🎀':'مرحباً يا أسطورة ⚡'):(gender==='girl'?'مرحباً بعودتك يا حبيبتي 🎀':'مرحباً بعودتك يا أسطورة ⚡');
    const subtitle=isFirstVisit?'أهلاً بك لأول مرة في RIMA STORE FF':'سعداء بعودتك إلى عائلة RIMA STORE FF';
    const el=document.createElement('section');
    el.id='rimaWelcomeToast';el.className='rima-welcome-overlay';
    el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-live','polite');el.setAttribute('dir','rtl');
    el.innerHTML=`
        <div class="rima-welcome-card">
            <button class="rima-welcome-close" type="button" aria-label="إغلاق رسالة الترحيب">×</button>
            <div class="rima-welcome-orbit rima-welcome-orbit-one"></div>
            <div class="rima-welcome-orbit rima-welcome-orbit-two"></div>
            <div class="rima-welcome-emblem" aria-hidden="true"><span>R</span><i>✦</i></div>
            <span class="rima-welcome-kicker">WELCOME TO</span>
            <strong class="rima-welcome-brand">RIMA STORE FF</strong>
            <span class="rima-welcome-divider"><i>✦</i></span>
            <div class="rima-welcome-greeting-row">
                <strong class="rima-welcome-title"></strong>
            </div>
            <span class="rima-welcome-name"></span>
            <small class="rima-welcome-subtitle"></small>
            <span class="rima-welcome-bottom-mark" aria-hidden="true">✧　✦　✧</span>
            <span class="rima-welcome-progress" aria-hidden="true"></span>
        </div>`;
    el.querySelector('.rima-welcome-title').textContent=title;
    el.querySelector('.rima-welcome-name').textContent=safeName;
    el.querySelector('.rima-welcome-subtitle').textContent=subtitle;
    document.body.appendChild(el);
    const close=()=>{
        clearTimeout(window.rimaWelcomeTimer);
        el.classList.add('rima-welcome-leaving');
        setTimeout(()=>el.remove(),360);
    };
    el.querySelector('.rima-welcome-close').addEventListener('click',close);
    window.rimaWelcomeTimer=setTimeout(close,7000);
}
function welcomeSessionKey(){
    return 'rima_welcome_shown_' + String(profile?.token||'guest');
}
function hasShownWelcomeThisSession(){
    try{return sessionStorage.getItem(welcomeSessionKey())==='1'}catch(_){return false}
}
function markWelcomeShownThisSession(){
    try{sessionStorage.setItem(welcomeSessionKey(),'1')}catch(_){}
}
async function ensureProfileGender(){
    if(!profile||['boy','girl'].includes(profile.gender))return;
    await new Promise(resolve=>{
        openModal(`
            <section class="register-panel" dir="rtl">
                <div class="register-icon" aria-hidden="true"><span>R</span></div>
                <span class="register-kicker">RIMA STORE FF</span>
                <h2>اختيار بسيط قبل المتابعة</h2>
                <p class="register-description">اختَر ولد أو بنت مرة واحدة فقط حتى نرحّب بك بالطريقة المناسبة.</p>
                <form id="genderForm" class="register-form">
                    <div class="register-field register-gender-field">
                        <label>اختَر الجنس (إجباري)</label>
                        <div class="register-gender-options">
                            <label class="register-gender-option"><input type="radio" name="gender" value="boy" required><span>ولد ⚡</span></label>
                            <label class="register-gender-option"><input type="radio" name="gender" value="girl" required><span>بنت 🎀</span></label>
                        </div>
                    </div>
                    <button class="register-submit" type="submit"><span>حفظ ومتابعة</span><span>✦</span></button>
                </form>
            </section>
        `);
        lockRegistrationModal();
        $('#genderForm').onsubmit=e=>{
            e.preventDefault();
            const gender=e.currentTarget.elements.namedItem('gender')?.value;
            if(!['boy','girl'].includes(gender))return;
            profile={...profile,gender};
            safeStorage.setItem(profileKey,JSON.stringify(profile));
            unlockRegistrationModal();
            closeModal();
            resolve();
        };
    });
}

function showStoreLoading(message='جاري تحميل الحسابات...'){
    let el=$('#storeLoadingOverlay');
    if(!el){
        el=document.createElement('div');
        el.id='storeLoadingOverlay';
        el.className='store-loading-overlay';
        el.setAttribute('role','status');
        el.setAttribute('aria-live','polite');
        el.innerHTML='<div class="store-loading-box"><span class="store-loader" aria-hidden="true"></span><strong class="store-loading-text"></strong><small>المرجو الانتظار قليلاً</small></div>';
        document.body.appendChild(el);
    }
    el.querySelector('.store-loading-text').textContent=message;
    el.classList.add('visible');
    return el;
}

function hideStoreLoading(){
    const el=$('#storeLoadingOverlay');
    if(el)el.classList.remove('visible');
}

function closePurchasePage(){
    const page=$('#accountPurchasePage');
    if(page)page.remove();
    document.body.classList.remove('purchase-page-open');
}
function openPurchasePage(html){
    closePurchasePage();
    const page=document.createElement('section');
    page.id='accountPurchasePage';
    page.className='account-purchase-page';
    page.setAttribute('dir','rtl');
    page.innerHTML=`
        <header class="account-purchase-topbar">
            <button type="button" class="account-purchase-back" id="purchasePageBack">← <span>الرجوع</span></button>
            <a class="account-purchase-brand" href="#home"><span>R</span> RIMA STORE FF</a>
            <span class="account-purchase-secure">طلب آمن <b>✦</b></span>
        </header>
        <div class="account-purchase-content">${html}</div>
        <footer class="account-purchase-bottom">RIMA STORE FF <span>✧</span> شكراً لثقتك بنا</footer>
    `;
    document.body.appendChild(page);
    document.body.classList.add('purchase-page-open');
    $('#purchasePageBack').onclick=closePurchasePage;
    page.querySelector('.account-purchase-brand').onclick=closePurchasePage;
    page.querySelector('.account-purchase-content').scrollTop=0;
}
function showReservationProofConfirm(){
    return new Promise(resolve=>{
        const previous=document.getElementById('rimaProofConfirmOverlay');
        if(previous)previous.remove();
        const overlay=document.createElement('div');
        overlay.id='rimaProofConfirmOverlay';
        overlay.className='rima-proof-confirm-overlay';
        overlay.setAttribute('role','presentation');
        overlay.innerHTML=`
            <section class="rima-proof-confirm-card" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="rimaProofConfirmTitle" aria-describedby="rimaProofConfirmMessage">
                <div class="rima-proof-confirm-glow" aria-hidden="true"></div>
                <div class="rima-proof-confirm-icon" aria-hidden="true"><span>✦</span><b>!</b></div>
                <span class="rima-proof-confirm-brand">RIMA STORE FF</span>
                <h2 id="rimaProofConfirmTitle">لم تُرفق صورة إثبات التعبئة</h2>
                <p id="rimaProofConfirmMessage">يمكنك إرسال طلب الحجز بدون صورة، لكن قد تستغرق مراجعته وقتاً أطول. هل تريد المتابعة؟</p>
                <div class="rima-proof-confirm-note"><span>ⓘ</span> يمكنك إرفاق الصورة في طلبك قبل الإرسال إذا رغبت.</div>
                <div class="rima-proof-confirm-actions">
                    <button type="button" class="rima-proof-confirm-yes" data-proof-confirm="yes">حسناً <span>✓</span></button>
                    <button type="button" class="rima-proof-confirm-no" data-proof-confirm="no">إلغاء</button>
                </div>
                <span class="rima-proof-confirm-footer">شكراً لثقتك بنا <i>✧</i></span>
            </section>`;
        document.body.appendChild(overlay);
        document.body.classList.add('rima-proof-confirm-open');
        const finish=value=>{
            overlay.classList.add('is-closing');
            document.body.classList.remove('rima-proof-confirm-open');
            setTimeout(()=>overlay.remove(),150);
            resolve(value);
        };
        overlay.querySelector('[data-proof-confirm="yes"]').addEventListener('click',()=>finish(true));
        overlay.querySelector('[data-proof-confirm="no"]').addEventListener('click',()=>finish(false));
        overlay.addEventListener('click',event=>{if(event.target===overlay)finish(false)});
        const onKey=event=>{
            if(event.key==='Escape'){
                document.removeEventListener('keydown',onKey);
                finish(false);
            }
        };
        document.addEventListener('keydown',onKey);
        overlay.querySelector('[data-proof-confirm="yes"]').focus();
    });
}

function openModal(html){
    closePurchasePage();
    const modal=$('#modal');
    const content=$('#modalContent');
    if(!modal||!content){
        console.error('Modal elements are missing.');
        return;
    }
    modal.removeAttribute('data-required-registration');
    const closeButton=$('#closeModal');
    if(closeButton)closeButton.hidden=false;
    content.innerHTML=html;
    modal.classList.remove('hidden');
}

function lockRegistrationModal(){
    const modal=$('#modal');
    if(!modal)return;
    modal.setAttribute('data-required-registration','true');
    const closeButton=$('#closeModal');
    if(closeButton)closeButton.hidden=true;
}

function unlockRegistrationModal(){
    const modal=$('#modal');
    if(modal)modal.removeAttribute('data-required-registration');
    const closeButton=$('#closeModal');
    if(closeButton)closeButton.hidden=false;
}

function closeModal(){
    closePurchasePage();
    const modal=$('#modal');
    if(modal?.getAttribute('data-required-registration')==='true')return;
    modal?.classList.add('hidden');
}

document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&$('#modal')?.getAttribute('data-required-registration')==='true'){
        event.preventDefault();
        event.stopPropagation();
    }
});

$('#closeModal')?.addEventListener('click',closeModal);
$('#modal')?.addEventListener('click',event=>{
    if(event.target?.id==='modal')closeModal();
});

const rimaHelpAnswers={
    buy:{
        title:'كيف أشتري الحساب؟',
        icon:'✦',
        body:'<p>اختَر الحساب الذي أعجبك من قسم حسابات البنات أو حسابات الشباب، ثم افتح صفحة الحساب وراجع الصور والتفاصيل والسعر بعناية.</p><ol><li>اضغط على زر <b>شراء الحساب</b>.</li><li>إذا طُلب منك التسجيل، احفظ اسمك للمتابعة.</li><li>اختر طريقة الأداء المتاحة واتبع المعلومات الظاهرة أمامك.</li><li>راجع ملخص الطلب، ثم أرسل الطلب وانتظر مراجعة المتجر.</li><li>يمكنك متابعة حالة الطلب من الإشعارات أو من صفحة حساباتي المحجوزة عندما تصبح متاحة.</li></ol><p class="rima-help-note">تأكد من مراجعة تفاصيل الحساب والطريقة المختارة قبل إرسال الطلب.</p>'
    },
    payment:{
        title:'ما هي طرق الدفع؟',
        icon:'◇',
        body:'<p>يعرض المتجر طرق الأداء المتاحة حسب الخدمة والحساب المختار:</p><ul><li><b>الجواهر 💎:</b> متاحة لجميع الدول، ويُطلب منك أن تشحن في معرّف اللاعب (ID) الذي ستشحن فيه.</li><li><b>Orange 🍊:</b> تعبئة Orange بالمغرب، مع إدخال كود التعبئة وقيمته.</li><li><b>Inwi:</b> تعبئة Inwi بالمغرب، مع إدخال كود التعبئة وقيمته.</li></ul><p>قد تختلف الطرق حسب إعدادات كل حساب. ستظهر لك فقط الطرق المفعّلة، وستجد تعليماتها داخل نموذج الطلب.</p><p class="rima-help-note">لا تُدخل معرّف اللاعب في خانات Orange أو Inwi؛ فهذه الطرق مخصصة لكود التعبئة وقيمته.</p>'
    },
    reserve:{
        title:'كيف أحجز حساباً؟',
        icon:'▣',
        body:'<p>الحجز متاح فقط للحسابات التي يظهر عليها أن الحجز متاح.</p><ol><li>افتح الحساب الذي تريد حجزه.</li><li>اضغط على <b>حجز الحساب</b>.</li><li>اختر إحدى طرق الحجز الظاهرة أمامك.</li><li>في حالة الجواهر، ستجد معرّف اللاعب مع زر النسخ.</li><li>في حالة Orange أو Inwi، أدخل كود التعبئة وحدد القيمة المطابقة له.</li><li>راجع البيانات وأرسل طلب الحجز، ثم انتظر رد المتجر.</li></ol><p>بعد مراجعة الطلب، ستظهر حالته وتفاصيله في صفحة <b>حساباتي المحجوزة</b>.</p><p class="rima-help-note">الصور الخاصة بإثبات الأداء اختيارية إذا ظهر بجانبها أنها اختيارية.</p>'
    },
    contact:{
        title:'كيف أتواصل مع صاحب المتجر؟',
        icon:'♡',
        body:'<p>يمكنك متابعة حالة طلبك من قسم حساباتي المحجوزة والإشعارات داخل الموقع.</p><p>لا ترسل كلمات المرور أو بيانات البطاقة البنكية لأي شخص.</p>'
    }
};
function openRimaHelpHome(){
    openModal(`<section class="rima-help-panel rima-help-home" dir="rtl">
        <div class="rima-help-emblem" aria-hidden="true">!؟</div>
        <span class="rima-help-kicker">RIMA STORE FF · HELP CENTER</span>
        <h2>ماذا تريد أن تعرف على الموقع؟</h2>
        <p class="rima-help-intro">اختر سؤالك، وستظهر لك صفحة مستقلة تشرح كل شيء خطوة بخطوة.</p>
        <div class="rima-help-question-list">
            <button type="button" class="rima-help-question" data-help-question="buy"><span class="rima-help-question-icon">✦</span><span><b>كيف أشتري الحساب؟</b><small>من اختيار الحساب حتى إرسال الطلب</small></span><i>←</i></button>
            <button type="button" class="rima-help-question" data-help-question="payment"><span class="rima-help-question-icon">◇</span><span><b>ما هي طرق الدفع؟</b><small>تعرّف على كل وسيلة أداء وشروطها</small></span><i>←</i></button>
            <button type="button" class="rima-help-question" data-help-question="reserve"><span class="rima-help-question-icon">▣</span><span><b>كيف أحجز حساباً؟</b><small>شرح خطوات الحجز حسب الطريقة</small></span><i>←</i></button>
        </div>
    </section>`);
}
function openRimaHelpAnswer(key){
    const item=rimaHelpAnswers[key];
    if(!item)return;
    openModal(`<section class="rima-help-panel rima-help-answer" dir="rtl">
        <button type="button" class="rima-help-back" data-help-back>→ العودة إلى الأسئلة</button>
        <div class="rima-help-emblem" aria-hidden="true">${item.icon}</div>
        <span class="rima-help-kicker">RIMA STORE FF · دليل المتجر</span>
        <h2>${item.title}</h2>
        <div class="rima-help-answer-body">${item.body}</div>
    </section>`);
}
$('#helpBtn')?.addEventListener('click',event=>{event.preventDefault();openRimaHelpHome();});
$('#rimaHelpQuickButton')?.addEventListener('click',openRimaHelpHome);
document.addEventListener('click',event=>{
    const question=event.target.closest('[data-help-question]');
    if(question){openRimaHelpAnswer(question.dataset.helpQuestion);return;}
    if(event.target.closest('[data-help-back]'))openRimaHelpHome();
});

function getToken(){return profile?.token||''}

// Accepted reservations are hidden on this browser/device marker only.
// Reservation details and notifications remain linked to the customer's store profile.
async function getMyReservedAccountIds(){
    if(!db||!deviceId)return new Set();
    try{
        const {data,error}=await db.rpc('get_my_reserved_account_ids_v1',{p_customer_token:getToken(),p_device_id:deviceId});
        if(error)throw error;
        return new Set((Array.isArray(data)?data:(data?[data]:[])).map(row=>String(row?.account_id||row||'')).filter(Boolean));
    }catch(error){console.warn('Reserved account list is unavailable:',error);return new Set();}
}

// Send a page-view record to Supabase. Anonymous visits are linked to the
// saved customer profile later through the same browser device marker.
let lastTrackedVisit='';
async function trackSiteVisit(){
    if(!db||!deviceId)return;
    const parts=(location.hash||'#home').slice(1).split('?')[0].split('/');
    const pagePath=(parts[0]==='track'||parts[0]==='service-track'
        ?[parts[0],parts[1]||''].join('/')
        :(parts[0]||'home')+(parts[1]?'/'+parts[1]:'' )).slice(0,300);
    const visitKey=pagePath+'|'+(profile?.token||'anonymous');
    if(visitKey===lastTrackedVisit)return;
    lastTrackedVisit=visitKey;
    try{
        const {error}=await db.rpc('record_store_site_visit_v1',{
            p_customer_token:getToken(),
            p_device_id:deviceId,
            p_page_path:pagePath
        });
        if(error)console.warn('Site visit was not recorded:',error.message);
    }catch(error){
        console.warn('Site visit tracking unavailable:',error);
    }
}

async function checkAccess(){
    const app=$('#app');
    const banner=$('#banner');

    // A temporary Supabase/CDN outage must not disable ordinary storefront navigation.
    // Database-backed actions still handle their own connection errors and RLS remains enforced.
    if(!db){
        document.body.classList.remove('access-blocked');
        app?.classList.remove('hidden');
        if(banner)banner.innerHTML='';
        return true;
    }

    if(!app){
        console.error('Access verification failed: #app or #banner is missing.');
        document.body.classList.add('access-blocked');
        return false;
    }

    try{
        const {data,error}=await db.rpc('get_store_access_status_v2',{
            p_customer_token:getToken(),
            p_device_id:deviceId
        });

        if(error)throw error;

        const access=Array.isArray(data)?data[0]:data;
        if(!access||typeof access!=='object'){
            throw new Error('The server returned an invalid access response.');
        }

        if(access.maintenance_enabled===true){
            document.body.classList.add('access-blocked');
            app.classList.remove('hidden');
            app.innerHTML=`
                <section class="full-screen-state maintenance-state" role="status">
                    <div class="state-symbol">🛠️</div>
                    <h1>المتجر تحت الصيانة</h1>
                    <p>نعتذر عن الإزعاج. المرجو العودة لاحقاً.</p>
                    <button class="primary-button" type="button" onclick="location.reload()">إعادة المحاولة ↻</button>
                </section>
            `;
            return false;
        }

        if(access.is_banned===true){
            const reason=String(access.ban_reason||'').trim()||'غير مصرح بها';
            document.body.classList.add('access-blocked');
            app.classList.remove('hidden');
            app.innerHTML=`
                <section class="full-screen-state banned-state" role="alert">
                    <div class="state-symbol">🚫</div>
                    <h1>تم حظرك من الموقع</h1>
                    <p><b>السبب:</b> ${esc(reason)}</p>
                </section>
            `;
            return false;
        }

        banner.innerHTML='';
        document.body.classList.remove('access-blocked');
        app.classList.remove('hidden');
        return true;

    }catch(error){
        // Keep navigation responsive during a temporary API failure.
        // Sensitive customer actions still require successful database operations.
        console.warn('Temporary access verification failure; keeping storefront navigation available:',error);
        document.body.classList.remove('access-blocked');
        app.classList.remove('hidden');
        if(banner)banner.innerHTML='';
        return true;
    }
}

async function loadAppearance(){
    if(!db)return;
    try{
        const {data,error}=await db.from('store_site_appearance')
            .select('background_mode,background_color,background_color_2')
            .eq('id',true)
            .maybeSingle();

        if(error||!data)return;

        const c1=/^#[0-9a-f]{6}$/i.test(data.background_color||'')?data.background_color:'#FAF6F9';
        const c2=/^#[0-9a-f]{6}$/i.test(data.background_color_2||'')?data.background_color_2:'#F5EFF9';
        const bg=data.background_mode==='gradient'
            ?`linear-gradient(135deg, ${c1}, ${c2})`
            :c1;

        document.documentElement.style.setProperty('--site-background',bg);
    }catch(e){
        console.warn('Appearance settings unavailable',e);
    }
}

function showRegister(){
    openModal(`
        <section class="register-panel" dir="rtl">
            <div class="register-decoration" aria-hidden="true">✧</div>
            <div class="register-icon" aria-hidden="true"><span>R</span></div>
            <span class="register-kicker">RIMA STORE FF · WELCOME</span>
            <h2>مرحبا بك في متجرنا</h2>
            <p class="register-description">اختَر اسماً يظهر معنا في طلباتك، واحتفظ به لتجربة تسوق أسهل في كل زيارة.</p>
            <form id="registerForm" class="register-form">
                <div class="register-field">
                    <label for="storeCustomerName">الاسم داخل المتجر</label>
                    <div class="register-input-wrap">
                        <span aria-hidden="true">✧</span>
                        <input id="storeCustomerName" name="name" minlength="3" maxlength="24"
                            autocomplete="nickname" placeholder="اكتب اسمك هنا..." required>
                    </div>
                    <small>من 3 إلى 24 حرفاً أو رقماً</small>
                </div>
                <div class="register-field register-gender-field">
                    <label>اختَر الجنس (إجباري)</label>
                    <div class="register-gender-options">
                        <label class="register-gender-option"><input type="radio" name="gender" value="boy" required><span>ولد ⚡</span></label>
                        <label class="register-gender-option"><input type="radio" name="gender" value="girl" required><span>بنت 🎀</span></label>
                    </div>
                </div>
                <button class="register-submit" type="submit">
                    <span>حفظ ومتابعة</span><span class="register-submit-mark" aria-hidden="true">✦</span>
                </button>
                <p class="register-privacy"><span aria-hidden="true">◆</span> سيتم حفظ الاسم على هذا الجهاز فقط.</p>
            </form>
        </section>
    `);
    lockRegistrationModal();
    $('#registerForm').onsubmit=register;
    $('#storeCustomerName')?.focus();
}

async function register(e){
    e.preventDefault();
    const name=e.currentTarget.elements.namedItem('name').value.trim();
    const gender=e.currentTarget.elements.namedItem('gender')?.value||'';
    if(!['boy','girl'].includes(gender)){
        toast('اختَر ولد أو بنت للمتابعة.');
        return;
    }

    if(name.length<3||name.length>24||!/[\p{L}]/u.test(name)||/[^\p{L}\p{N} _'-]/u.test(name)){
        toast('الاسم يجب أن يحتوي على حروف وأرقام فقط.');
        return;
    }

    try{
        const token=createStoreId();
        const {data,error}=await db.rpc('register_customer_profile_v1',{
            p_name:name,
            p_token:token
        });

        if(error||!(data===true||data?.registered===true)){
            const errorText=String(error?.message||'').toLowerCase();
            const duplicateName=error?.code==='23505'||errorText.includes('duplicate')||errorText.includes('unique')||data===false;
            toast(duplicateName?'هذا الاسم مستعمل بالفعل، المرجو اختيار اسم آخر.':'تعذر إنشاء الحساب. حاول مجدداً.');
            $('#storeCustomerName')?.focus();
            return;
        }

        const {error:deviceError}=await db.rpc('register_store_customer_device_v1',{
            p_customer_token:token,
            p_device_id:deviceId
        });

        if(deviceError){
            toast('تم إنشاء الحساب، لكن تعذر ربط الجهاز. حدّث الصفحة وحاول مجدداً.');
            return;
        }

        profile={name,token,gender};
        safeStorage.setItem(profileKey,JSON.stringify(profile));
        // First-time registrations should not receive the returning-customer release note.
        safeStorage.setItem(versionIntroKey+'_'+String(token),'1');
        lastTrackedVisit='';
        await trackSiteVisit();
        // Fetch this customer's unread notifications immediately after first registration.
        refreshNotifications().catch(error=>console.warn('Post-registration notification refresh failed:',error));

        const registerPanel=$('.register-panel');
        if(registerPanel){
            registerPanel.classList.add('register-success-state');
            registerPanel.innerHTML=`
                <div class="register-success-mark" aria-hidden="true"><span>✓</span></div>
                <span class="register-kicker">RIMA STORE FF</span>
                <h2>تم حفظ اسمك بنجاح</h2>
                <p class="register-description">أهلاً بك معنا. حسابك جاهز، نتمنى لك تجربة تسوق سهلة وممتعة.</p>
                <div class="register-success-line"><span></span></div>
            `;
            await new Promise(resolve=>setTimeout(resolve,1450));
        }
        unlockRegistrationModal();
        closeModal();
        markWelcomeShownThisSession();
        showWelcome(name, true, gender);

        const accessOk=await checkAccess();
        if(!accessOk)return;

        if(pendingDestination){
            const destination=pendingDestination;
            pendingDestination=null;

            if(destination==='#payment'){
                document.querySelector('#payment')?.scrollIntoView({behavior:'smooth'});
            }else if(location.hash===destination){
                await route();
            }else{
                location.hash=destination;
            }
        }
    }catch(error){
        console.error('Customer registration failed:',error);
        toast('تعذر إتمام التسجيل بسبب مشكلة في الاتصال. حاول مجدداً.');
    }
}

const profileButton=$('#profileBtn');
if(profileButton){
    profileButton.onclick=()=>{
        if(!profile){showRegister();return;}
        openModal('<section class="rima-account-panel" dir="rtl">'+
            '<div class="rima-account-panel-mark">R</div>'+
            '<span class="rima-account-panel-kicker">RIMA STORE FF</span>'+
            '<h2>حسابي</h2>'+
            '<div class="rima-account-panel-info"><small>اسم الحساب</small><strong>'+esc(profile.name)+'</strong><small>القسم</small><strong>'+(profile.gender==='girl'?'حسابات البنات 🎀':'حسابات الشباب ⚡')+'</strong></div>'+
            '<p class="rima-account-locked-note">تم حفظ حسابك على هذا الجهاز. لا يمكن تسجيل الخروج أو تغيير الاسم من داخل المتجر.</p>'+
            '</section>');
    };
}
function accountCard(a){
    const img=a.cover_image_url||'';
    const reservationBadge=a.reservation_options?.enabled===true
        ?'<span class="tag reservation-available">✦ الحجز متاح</span>'
        :'<span class="tag reservation-unavailable">✦ الحجز غير متاح</span>';
    const createdAt=Date.parse(a.created_at||'');
    const now=Date.now();
    // Existing launch batches for the new-account badge; each badge lasts 48 hours from creation.
    const initialNewAccountIds=new Set([
        'd90948a4-ab07-43da-86c3-3b66a193ad3d',
        '740d2faf-50a2-4e1b-b838-8f9edb52e251',
        'e1fd0e23-9b8e-4c07-bf53-3c1238efa848',
        '0392a82d-50d8-424d-a782-ed9ca92d8b78'
    ]);
    const initialNewGirlsAccountIds=new Set([
        '424a9cba-0e8b-4fe3-aa15-9c04e5e621a6',
        'd0fba968-87e0-43dc-b001-32546387c800',
        'b7e2407a-3593-4f57-99b4-ee458f855c80',
        '75337196-a1d4-4479-9884-1720a75892cd'
    ]);
    const newBadgeRolloutStart=Date.parse('2026-12-12T00:32:00Z');
    const isInitialBoysBatch=a.category==='boys'&&initialNewAccountIds.has(String(a.id));
    const isInitialGirlsBatch=a.category==='girls'&&initialNewGirlsAccountIds.has(String(a.id));
    const isFutureNewAccount=Number.isFinite(createdAt)&&createdAt>=newBadgeRolloutStart;
    const isEligibleNewAccount=isInitialBoysBatch||isInitialGirlsBatch||isFutureNewAccount;
    const ageMs=now-createdAt;
    const isNewAccount=Number.isFinite(createdAt)&&createdAt>0&&ageMs>=0&&ageMs<172800000&&isEligibleNewAccount;
    const newAccountBadge=isNewAccount?'<span class="rima-new-account-badge"><i aria-hidden="true">✦</i> جديد <i aria-hidden="true">✦</i></span>':'';
    return '<article class="dynamic-card account-showcase-card rima-account-teaser">'
        +(img?'<img src="'+esc(img)+'" alt="'+esc(a.title)+'" loading="lazy">':'<div class="account-card-placeholder">🎮</div>')
        +'<div class="account-card-body"><div class="account-card-top"><h3>'+esc(a.title)+'</h3>'
        +newAccountBadge
        +(a.recommended?'<span class="tag recommended">⭐ موصى بها</span>':'')
        +reservationBadge
        +'</div><button class="primary-button" data-account="'+esc(a.id)+'">عرض التفاصيل والشراء ✦</button></div></article>';
}

function offerCard(o){
    const icon=o.offer_type==='diamonds'?'💎':o.offer_type==='membership'?'👑':'🎁';
    const price=[o.price,o.currency].filter(Boolean).join(' ');
    const details=[
        o.quantity?(`الكمية: ${esc(o.quantity)}`):'',
        o.period?(`المدة: ${o.period==='weekly'?'أسبوعية':'شهرية'}`):''
    ].filter(Boolean);

    return `<article class="dynamic-card offer-card">
        ${o.image_url?`<img src="${esc(o.image_url)}" alt="${esc(o.title)}">`:`<div class="cover" style="display:grid;place-items:center;font-size:42px">${icon}</div>`}
        <div class="offer-card-content">
            <span class="tag ${o.recommended?'recommended':''}">
                ${o.recommended?'⭐ موصى بها':o.offer_type==='diamonds'?'جواهر':o.offer_type==='membership'?'عضويات':'خدمات'}
            </span>
            <h3>${esc(o.title)}</h3>
            <p class="offer-description">${esc(o.description||'')}</p>
            ${details.length?`<div class="offer-details">${details.map(x=>`<span>${x}</span>`).join('')}</div>`:''}
            <div class="offer-price"><small>السعر</small><strong>${esc(price||'يحدد لاحقاً')}</strong></div>
            <button class="btn" data-offer="${esc(o.id)}">اختيار العرض</button>
        </div>
    </article>`;
}

async function attachDiscounts(rows){
    try{
        const {data}=await db.from('store_discounts')
            .select('scope,account_id,percent')
            .eq('is_active',true);

        const all=(data||[]).find(x=>x.scope==='all');
        const byId=new Map((data||[])
            .filter(x=>x.scope==='account')
            .map(x=>[String(x.account_id),x]));

        return (rows||[]).map(a=>({
            ...a,
            discount:byId.get(String(a.id))||all||null
        }));
    }catch(e){
        return rows||[];
    }
}

async function loadHome(){
    return true;
}

async function loadAccountCategories(){
    $('#app').innerHTML=`
        <section class="container category-picker-page">
            <a class="back-link" href="#home">← الرئيسية</a>
            <div class="section-heading">
                <div class="section-tag">ACCOUNT COLLECTION</div>
                <h1>اختَر قسم الحسابات</h1>
                <p>اختَر القسم المناسب لمشاهدة الحسابات المتوفرة.</p>
            </div>
            
            <div class="gender-choice-grid">
                <a class="gender-choice-card girls-choice" href="#girls" data-category-target="girls" aria-label="فتح قسم حسابات البنات">
                    <span class="gender-choice-icon" aria-hidden="true">
                        <svg viewBox="0 0 96 96" focusable="false"><circle cx="48" cy="34" r="17" fill="currentColor" opacity=".9"/><path d="M18 83c2-19 13-29 30-29s28 10 30 29" fill="currentColor" opacity=".9"/><path d="M30 34c0-19 9-28 19-28 12 0 20 10 20 25-5-6-10-9-17-10-5 7-12 11-22 13Z" fill="currentColor"/></svg>
                    </span>
                    <h2>حسابات البنات</h2>
                    <span class="category-account-count" id="girlsAccountCount" aria-live="polite"><b>—</b><span>حساب متوفر</span></span>
                    <p>تصفّحي الحسابات المتوفرة واختاري ما يناسبك.</p>
                    <span class="account-explore-button">اكتشفي الحسابات <span aria-hidden="true">←</span></span>
                </a>
                <a class="gender-choice-card boys-choice" href="#boys" data-category-target="boys" aria-label="فتح قسم حسابات الأولاد">
                    <span class="gender-choice-icon" aria-hidden="true">
                        <svg viewBox="0 0 96 96" focusable="false"><circle cx="48" cy="34" r="17" fill="currentColor" opacity=".9"/><path d="M18 83c2-19 13-29 30-29s28 10 30 29" fill="currentColor" opacity=".9"/><path d="M31 29c2-15 9-23 19-23 9 0 16 7 18 20-10-6-24-6-37 3Z" fill="currentColor"/></svg>
                    </span>
                    <h2>حسابات الأولاد</h2>
                    <span class="category-account-count" id="boysAccountCount" aria-live="polite"><b>—</b><span>حساب متوفر</span></span>
                    <p>تصفّح الحسابات المتوفرة واختر ما يناسبك.</p>
                    <span class="account-explore-button">اكتشف الحسابات <span aria-hidden="true">←</span></span>
                </a>
            </div>
        </section>
    `;

    try{
        const [girlsResult,boysResult]=await Promise.all([
            db.from('accounts').select('id').eq('category','girls').eq('is_active',true),
            db.from('accounts').select('id').eq('category','boys').eq('is_active',true)
        ]);
        if(girlsResult.error||boysResult.error)throw girlsResult.error||boysResult.error;
        const reservedIds=await getMyReservedAccountIds();
        const girlsCount=(girlsResult.data||[]).filter(x=>!reservedIds.has(String(x.id))).length;
        const boysCount=(boysResult.data||[]).filter(x=>!reservedIds.has(String(x.id))).length;
        const girlsEl=$('#girlsAccountCount');
        const boysEl=$('#boysAccountCount');
        if(girlsEl)girlsEl.innerHTML='<b>'+girlsCount+'</b><span>حساب متوفر</span>';
        if(boysEl)boysEl.innerHTML='<b>'+boysCount+'</b><span>حساب متوفر</span>';
    }catch(error){
        console.error('Category account counts:',error);
        ['girlsAccountCount','boysAccountCount'].forEach(id=>{
            const el=$('#'+id);
            if(el)el.textContent='عدد الحسابات غير متاح حالياً';
        });
    }
}

/* Same manual scroll control for both account categories */
function startRimaCategoryAutoScroll(){
    const notice=$('#rimaCategoryAutoScrollNotice');
    if(!notice)return;
    const arrow=notice.querySelector('.rima-auto-scroll-arrow');
    const label=notice.querySelector('b');
    let direction='down';
    const update=()=>{
        const max=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
        const nearBottom=max>30&&(window.scrollY||window.pageYOffset)>=max-70;
        direction=nearBottom?'up':'down';
        arrow.textContent=direction==='down'?'⌄':'⌃';
        label.textContent=direction==='down'?'شاهد جميع الحسابات':'ارجع إلى أعلى الصفحة';
        notice.setAttribute('aria-label',direction==='down'?'شاهد جميع الحسابات':'ارجع إلى أعلى الصفحة');
        notice.dataset.direction=direction;
    };
    notice.addEventListener('click',()=>{
        const target=direction==='down'?Math.max(0,document.documentElement.scrollHeight-window.innerHeight):0;
        window.scrollTo({top:target,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    });
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    update();
}

async function loadCategory(category){
    showStoreLoading('جاري تحميل حسابات '+(category==='girls'?'البنات':'الأولاد')+'...');
    $('#app').classList.remove('hidden');

    $('#app').innerHTML=`
        <section class="section">
            <a href="#home">← الرئيسية</a>
            <h1>${category==='girls'?'حسابات فري فاير بنات':'حسابات فري فاير شباب'}</h1>
            <div id="categoryAccountCount" class="category-page-account-count" aria-live="polite">الحسابات المتوفرة</div>
            <button type="button" id="rimaCategoryAutoScrollNotice" class="rima-detail-auto-scroll-notice" aria-label="شاهد جميع الحسابات"><span class="rima-auto-scroll-arrow">↓</span><b>شاهد جميع الحسابات</b></button>
            <div id="categoryCards" class="dynamic-account-grid"></div>
        </section>
    `;

    try{
        const query=db.from('accounts')
            .select('*')
            .eq('category',category)
            .eq('is_active',true)
            .order('created_at',{ascending:false});

        const timeout=new Promise((_,reject)=>
            setTimeout(()=>reject(new Error('timeout')),12000)
        );

        const {data:raw,error}=await Promise.race([query,timeout]);
        if(error)throw error;
        const reservedIds=await getMyReservedAccountIds();
        const alwaysVisibleAccountIds=new Set([
            '192fc35c-0388-4caa-b09e-93aff32b7a8d', // حساب برايم 3 😊
            '3c1cd1f1-0a2e-4b6e-b7e4-dd130c49782b'  // حساب برايم 1 نادر🫀
        ]);
        const visibleAccounts=(raw||[]).filter(account=>
            alwaysVisibleAccountIds.has(String(account.id))||!reservedIds.has(String(account.id))
        );
        const data=await attachDiscounts(visibleAccounts);
        const countEl=$('#categoryAccountCount');
        if(countEl)countEl.innerHTML='<strong>'+visibleAccounts.length+'</strong><span>حساب متوفر</span>';

        $('#categoryCards').innerHTML=(data||[]).map(accountCard).join('')||'<p class="muted">لا توجد حسابات متاحة حالياً.</p>';

    }catch(err){
        console.error(err);
        const countEl=$('#categoryAccountCount');
        if(countEl)countEl.textContent='تعذر تحديد العدد حالياً';
        $('#categoryCards').innerHTML='<p class="muted">تعذر تحميل الحسابات. تحقق من الاتصال وحاول مجدداً.</p>';
    }finally{
        hideStoreLoading();
        startRimaCategoryAutoScroll();
    }
}


function openReservedAccountDetails(r){
    const gallery=Array.isArray(r.account_features?._gallery)?r.account_features._gallery.map(x=>x.image_url).filter(Boolean):[];
    const photos=[r.account_cover_image,...gallery].filter((url,index,all)=>url&&all.indexOf(url)===index);
    const features=[];
    const opts=r.account_features||{};
    if(opts.diamonds?.enabled===true)features.push('💎 '+(opts.diamonds.quantity||0)+' جوهرة');
    if(opts.membership?.enabled===true)features.push('👑 '+(opts.membership.quantity||1)+' عضوية '+(opts.membership.period==='monthly'?'شهرية':'أسبوعية'));
    const modal=document.createElement('div');
    modal.className='rima-reserved-detail-overlay';
    modal.innerHTML='<section class="rima-reserved-detail-modal" role="dialog" aria-modal="true" aria-label="تفاصيل الحساب المحجوز">'+
        '<div class="rima-reserved-detail-head"><h2>تفاصيل الحساب المحجوز</h2><button type="button" class="rima-reserved-detail-close" aria-label="إغلاق">×</button></div>'+
        '<h3>'+esc(r.account_title||'حساب فري فاير')+'</h3>'+
        (photos.length?'<img class="rima-reserved-detail-main-photo" id="rimaReservedDetailMainPhoto" src="'+esc(photos[0])+'" alt="'+esc(r.account_title||'صورة الحساب')+'">':'<div class="rima-reserved-detail-no-photo">لا توجد صور لهذا الحساب</div>')+
        (photos.length>1?'<div class="rima-reserved-detail-gallery">'+photos.map((url,i)=>'<button type="button" data-reserved-photo="'+i+'" aria-label="عرض الصورة '+(i+1)+'"><img src="'+esc(url)+'" alt=""></button>').join('')+'</div>':'')+
        (r.account_description?'<div class="rima-reserved-detail-section"><h4>وصف الحساب</h4><p>'+esc(r.account_description)+'</p></div>':'')+
        (features.length?'<div class="rima-reserved-detail-section"><h4>مميزات الحساب</h4><p>'+features.map(esc).join(' · ')+'</p></div>':'')+
        '<div class="rima-reserved-detail-meta">'+
        (r.account_price!==null&&r.account_price!==undefined?'<div><small>السعر</small><strong>'+esc(r.account_price)+' '+esc(r.account_currency||'')+'</strong></div>':'')+
        '<div><small>الفئة</small><strong>'+esc(r.account_category==='girls'?'حسابات البنات':'حسابات الشباب')+'</strong></div>'+
        '</div>'+
        (r.account_video_url?'<div class="rima-reserved-detail-section"><h4>فيديو الحساب</h4><video controls playsinline preload="metadata"><source src="'+esc(r.account_video_url)+'"></video></div>':'')+
        '<button type="button" class="rima-reserved-detail-close-bottom">إغلاق</button></section>';
    document.body.appendChild(modal);
    const close=()=>modal.remove();
    modal.querySelectorAll('.rima-reserved-detail-close,.rima-reserved-detail-close-bottom').forEach(x=>x.addEventListener('click',close));
    modal.addEventListener('click',event=>{if(event.target===modal)close();});
    modal.querySelectorAll('[data-reserved-photo]').forEach(button=>button.addEventListener('click',()=>{
        const photo=photos[Number(button.dataset.reservedPhoto)];
        const main=modal.querySelector('#rimaReservedDetailMainPhoto');
        if(main&&photo)main.src=photo;
    }));
}

async function loadCustomerReservations(){
    if(!profile){showRegister();return;}
    $('#app').innerHTML='<section class="container rima-customer-reservations" style="padding:35px 0">'+
        '<a class="back-link" href="#accounts">← العودة إلى الحسابات</a>'+
        '<div class="section-heading"><div class="section-tag">RIMA STORE · MY RESERVATIONS</div><h1>حساباتي المحجوزة ✦</h1><p>طلبات الحجز التي تمت مراجعتها، سواء بالقبول أو الرفض، مع جميع تفاصيلها.</p></div>'+
        '<div id="customerReservationList"><p class="muted">جاري تحميل حجوزاتك...</p></div></section>';
    try{
        const {data,error}=await db.rpc('get_customer_reservations_v1',{p_customer_token:getToken(),p_device_id:deviceId});
        if(error)throw error;
        const rows=Array.isArray(data)?data:(data?[data]:[]);
        const list=$('#customerReservationList');
        const dateLabel=value=>{
            if(!value)return '—';
            const d=new Date(value);
            return Number.isNaN(d.getTime())?esc(value):esc(new Intl.DateTimeFormat('ar-MA',{dateStyle:'medium',timeStyle:'short'}).format(d));
        };
        list.innerHTML=rows.length?rows.map(r=>{
            const accepted=r.status==='accepted';
            const method=r.payment_method==='diamonds'?'💎 الجواهر':r.payment_method==='orange'?'Orange':r.payment_method==='inwi'?'Inwi':r.payment_method||'—';
            const opts=r.account_features||{};
            const features=[];
            if(opts.diamonds?.enabled===true)features.push('💎 '+(opts.diamonds.quantity||0)+' جوهرة');
            if(opts.membership?.enabled===true)features.push('👑 '+(opts.membership.quantity||1)+' عضوية '+(opts.membership.period==='monthly'?'شهرية':'أسبوعية'));
            const featureHtml=features.length?'<div class="rima-reservation-features"><small>محتويات الحساب</small><strong>'+features.map(esc).join(' · ')+'</strong></div>':'';
            const imageHtml=r.account_cover_image?'<img class="rima-reservation-account-image" src="'+esc(r.account_cover_image)+'" alt="'+esc(r.account_title)+'" loading="lazy">':'';
            const rechargeHtml=(r.payment_method==='orange'||r.payment_method==='inwi')?'<div><small>كود التعبئة</small><strong dir="ltr">'+esc(r.recharge_code||'—')+'</strong></div>':'';
            const playerHtml=r.payment_method==='diamonds'?'<div><small>Player ID</small><strong dir="ltr">'+esc(r.player_id||'—')+'</strong></div>':'';
            return '<article class="rima-customer-reservation-card '+(accepted?'is-accepted':'is-rejected')+'">'+
                '<div class="rima-customer-reservation-top"><span class="rima-reservation-status">'+(accepted?'✓ تم قبول الحجز':'✕ تم رفض الحجز')+'</span><small>'+esc(r.account_category==='girls'?'حسابات البنات':'حسابات الشباب')+'</small></div>'+
                imageHtml+
                '<h3>'+esc(r.account_title||'حساب فري فاير')+'</h3>'+
                (r.account_description?'<p class="rima-reservation-description">'+esc(r.account_description)+'</p>':'')+
                featureHtml+
                '<div class="rima-customer-reservation-details">'+
                '<div><small>طريقة الحجز</small><strong>'+esc(method)+'</strong></div>'+
                '<div><small>القيمة المختارة</small><strong>'+esc(r.payment_amount??'—')+' '+esc(r.payment_unit||'')+'</strong></div>'+
                playerHtml+rechargeHtml+
                '<div><small>تاريخ إرسال الطلب</small><strong>'+dateLabel(r.created_at)+'</strong></div>'+
                '<div><small>تاريخ '+(accepted?'القبول':'الرفض')+'</small><strong>'+dateLabel(r.reviewed_at)+'</strong></div>'+
                '</div>'+
                (r.admin_note?'<p class="rima-reservation-admin-note"><strong>'+(accepted?'ملاحظة الإدارة':'سبب الرفض')+': </strong>'+esc(r.admin_note)+'</p>':'')+
                '<div class="rima-reservation-owner-message '+(accepted?'is-accepted':'is-rejected')+'">'+(accepted?'تمت الموافقة على طلب الحجز. احتفظ بهذه التفاصيل للرجوع إليها.':'تم رفض طلب الحجز. يمكنك مراجعة سبب الرفض الموضح أعلاه.')+'</div>'+
                '<button type="button" class="rima-reserved-account-detail-btn" data-reserved-account-detail="'+rows.indexOf(r)+'">تفاصيل الحساب المحجوز ✦</button></article>';
        }).join(''):'<div class="rima-reservations-empty"><span>✧</span><h3>لا توجد طلبات تمت مراجعتها حالياً</h3><p>بعد قبول طلب الحجز أو رفضه، ستظهر نتيجته وتفاصيله هنا.</p></div>';
        list.querySelectorAll('[data-reserved-account-detail]').forEach(button=>{
            button.addEventListener('click',()=>{
                const reservation=rows[Number(button.dataset.reservedAccountDetail)];
                if(reservation)openReservedAccountDetails(reservation);
            });
        });
    }catch(error){
        console.error('Could not load customer reservations:',error);
        $('#customerReservationList').innerHTML='<div class="rima-reservations-empty"><h3>تعذر تحميل الحجوزات</h3><p>حاول تحديث الصفحة بعد قليل.</p></div>';
    }
}

async function loadServices(kind=null){
    $('#app').classList.remove('hidden');

    if(!kind){
        document.querySelector('#payment')?.scrollIntoView({behavior:'smooth',block:'start'});
        return;
    }

    const guidance=kind==='diamonds'
        ?'ستجد هنا عروض شحن الجواهر المتوفرة. اختر العرض المناسب ثم اضغط على الطلب لإكمال عملية الدفع.'
        :'ستجد هنا العضويات المتوفرة. اختر العضوية المناسبة ثم اضغط على الطلب لإكمال عملية الدفع.';

    $('#app').innerHTML=`
        <section class="container service-list-page" style="padding:35px 0">
            <a class="back-link" href="#services">← العودة إلى طرق الدفع</a>
            <div class="section-heading">
                <div class="section-tag">STORE OFFERS</div>
                <h1>${kind==='membership'?'العضويات المتوفرة':'عروض شحن الجواهر'}</h1>
                <p>اختر العرض الذي يناسبك، ثم أكمل طلبك مباشرة.</p>
            </div>
            <div class="notice service-guidance">${esc(guidance)}</div>
            <div id="serviceCards" class="dynamic-offer-grid">جاري تحميل العروض...</div>
        </section>
    `;

    let q=db.from('store_offers')
        .select('*')
        .eq('is_active',true)
        .order('sort_order')
        .order('created_at',{ascending:false});

    q=q.eq('offer_type',kind);

    const {data,error}=await q;

    $('#serviceCards').innerHTML=error
        ?'<p class="muted">تعذر تحميل العروض.</p>'
        :(data||[]).map(offerCard).join('')||'<p class="muted">لا توجد عروض متاحة حالياً.</p>';
}

/* Manual scroll guide for account detail pages */
function startRimaDetailAutoScroll(){
    const notice=$('#rimaDetailAutoScrollNotice');
    if(!notice)return;
    const arrow=notice.querySelector('.rima-auto-scroll-arrow');
    const label=notice.querySelector('b');
    let direction='down';
    const update=()=>{
        const max=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
        const nearBottom=max>30&&(window.scrollY||window.pageYOffset)>=max-70;
        direction=nearBottom?'up':'down';
        arrow.textContent=direction==='down'?'⌄':'⌃';
        label.textContent=direction==='down'?'شاهد باقي تفاصيل الحساب':'ارجع إلى أعلى الصفحة';
        notice.setAttribute('aria-label',direction==='down'?'شاهد باقي تفاصيل الحساب':'ارجع إلى أعلى الصفحة');
        notice.dataset.direction=direction;
    };
    notice.addEventListener('click',()=>{
        const target=direction==='down'?Math.max(0,document.documentElement.scrollHeight-window.innerHeight):0;
        window.scrollTo({top:target,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    });
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    update();
}

/* Account details + purchase and exchange buttons */
async function loadAccount(id){
    const result=await db.from('accounts')
        .select('*')
        .eq('id',id)
        .eq('is_active',true)
        .single();

    let a=result.data;

    if(result.error||!a){
        toast('هذا الحساب غير متوفر حالياً');
        return;
    }
    const reservedIds=await getMyReservedAccountIds();
    if(reservedIds.has(String(a.id))){
        toast('هذا الحساب محجوز لك بالفعل. يمكنك العثور عليه في حساباتي المحجوزة.');
        location.hash='#reservations';
        return;
    }

    a=(await attachDiscounts([a]))[0];
    currentAccount=a;

    const {data:imgs}=await db.from('account_images')
        .select('image_url,sort_order')
        .eq('account_id',id)
        .order('sort_order');

    const all=[a.cover_image_url,...(imgs||[]).map(x=>x.image_url)].filter(Boolean);
    const opts=a.purchase_options||{};
    const reservationEnabled=a.reservation_options?.enabled===true;
    const features=[];

    if(opts.membership?.enabled===true){
        features.push(`👑 ${opts.membership.quantity||1} عضوية ${opts.membership.period==='monthly'?'شهرية':'أسبوعية'}`);
    }

    if(opts.diamonds?.enabled===true){
        features.push(`💎 ${opts.diamonds.quantity||0} جوهرة`);
    }

    const reservationPriceItems=[];
    if(reservationEnabled){
        const reservationLabels={diamonds:'💎',orange:'Orange',inwi:'Inwi'};
        for(const key of ['diamonds','orange','inwi']){
            const cfg=a.reservation_options?.[key]||{};
            if(cfg.enabled!==true)continue;
            const value=key==='diamonds'?Number(cfg.quantity||0):Number(cfg.amount||0);
            if(value<=0)continue;
            reservationPriceItems.push('<span class="rima-detail-reservation-price rima-detail-reservation-'+key+'"><b>'+reservationLabels[key]+'</b> '+value.toLocaleString('fr-MA')+(key==='diamonds'?' جوهرة':' DH')+'</span>');
        }
    }
    const reservationPriceHtml=reservationPriceItems.length?'<div class="rima-detail-reservation-box"><span class="rima-detail-reservation-title">مبلغ الحجز</span><div class="rima-detail-reservation-list">'+reservationPriceItems.join('')+'</div></div>':'';
    const startPrice=Number(a.price||a.price_orange||a.price_inwi||0);

    $('#app').innerHTML=`
        <section class="container" style="padding:30px 0">
            <article class="detail status-card">
                <a href="#${a.category==='boys'?'boys':'girls'}">← رجوع للحسابات</a>
                <div class="rima-detail-heading-row">
                    <h1>${esc(a.title)}</h1>
                    <button type="button" id="rimaDetailAutoScrollNotice" class="rima-detail-auto-scroll-notice" aria-label="التمرير التلقائي إلى الأسفل"><span class="rima-auto-scroll-arrow">↓</span><b>تمرير تلقائي</b></button>
                </div>
                ${a.recommended?'<span class="tag recommended">⭐ موصى بها</span>':''}
                ${a.discount?`<span class="discount-ribbon"><span class="discount-ribbon-icon">✦</span><span>عرض خاص</span><strong>تخفيض ${esc(a.discount.percent)}%</strong></span>`:''}
                <div class="account-detail-price">
                    <span>ثمن الحساب</span>
                    <strong>${startPrice?money(startPrice,a.currency||'DH'):'حسب طريقة الدفع'}</strong>
                </div>
                ${reservationPriceHtml}
                ${features.length?`<div class="account-card-features">${features.map(x=>`<span>${x}</span>`).join('')}</div>`:''}
                <div>
                    <img id="mainPhoto" class="detail-main-photo" src="${esc(all[0]||'')}" alt="${esc(a.title)}">
                </div>
                <div class="gallery">
                    ${all.map(x=>`<img src="${esc(x)}" data-photo="${esc(x)}">`).join('')}
                </div>
                <p class="muted">${esc(a.description||'لا يوجد وصف إضافي.')}</p>
                ${a.video_url?`<video controls style="width:100%;max-height:360px;border-radius:14px"><source src="${esc(a.video_url)}"></video>`:''}

                <div class="account-action-buttons">
                    <button id="buyAccount" class="primary-button">شراء الحساب ✦</button>
                    ${reservationEnabled?'<button id="reserveAccount" class="reserve-account-button" type="button">حجز الحساب ✦</button>':'<div class="rima-reservation-unavailable" role="status"><span class="rima-reservation-unavailable-icon" aria-hidden="true">ⓘ</span><span><strong>الحجز غير متوفر لهذا الحساب حالياً</strong><small>يمكنك شراء الحساب مباشرة من الزر أعلاه.</small></span></div>'}
                    <button id="exchangeAccount" class="exchange-account-button" type="button">🔄 تبديل الحساب</button>
                </div>
            </article>
        </section>
    `;

    document.querySelectorAll('[data-photo]').forEach(x=>{
        x.onclick=()=>$('#mainPhoto').src=x.dataset.photo;
    });

    $('#buyAccount').onclick=()=>showAccountPurchase(a);
    $('#reserveAccount')?.addEventListener('click',()=>showAccountReservation(a));

    /* Fixed: attach the confirmation button handler after creating the modal */
    $('#exchangeAccount').onclick=()=>{
        openModal(`
            <div style="text-align:center;padding:15px">
                <div style="font-size:42px;margin-bottom:12px">🔄</div>
                <h2>تبديل الحساب</h2>
                <p class="muted">تبديل الحساب غير متوفر حالياً، المرجو العودة لاحقاً.</p>
                <button class="primary-button" id="exchangeOk" type="button">حسناً</button>
            </div>
        `);

        $('#exchangeOk').onclick=closeModal;
    };
    startRimaDetailAutoScroll();
}

function showAccountReservation(a){
    if(!profile){showRegister();toast('أنشئ حساب المتجر أولاً لإرسال طلب الحجز');return;}
    const options=a.reservation_options||{};
    if(options.enabled!==true){toast('الحجز غير متاح لهذا الحساب حالياً');return;}
    const playerId=String(a.player_id||'').trim();
    if(!playerId){toast('معرّف الحساب غير مضبوط حالياً. تواصل مع المتجر.');return;}
    const methods=[];
    let choices='';
    for(const key of ['diamonds','orange','inwi']){
        const cfg=options[key]||{};
        if(cfg.enabled!==true)continue;
        const amount=key==='diamonds'?Number(cfg.quantity||0):Number(cfg.amount||0);
        if(key==='diamonds'&&amount<=0)continue;
        const label=key==='diamonds'?'💎 الجواهر':key==='orange'?'🍊 Orange':'🟣 Inwi';
        const unit=key==='diamonds'?'جوهرة':'DH';
        const country=key==='diamonds'?'متاح لجميع الدول':'المغرب فقط';
        methods.push({key,amount,label,unit});
        choices+='<label class="choice purchase-choice purchase-choice-'+key+'"><input type="radio" name="reservationMethod" value="'+key+'" required><span><b>'+label+'</b><small>'+(amount>0?'قيمة الحجز: '+amount.toLocaleString('fr-MA')+' '+unit:(key==='diamonds'?'قيمة الحجز غير محددة':'اختر قيمة التعبئة وأدخل الكود'))+' · '+country+'</small>'+(key==='diamonds'?'<span class="rima-global-recommended">⭐ موصى بها لجميع الدول</span>':'')+'</span></label>';
    }
    if(!methods.length){toast('لا توجد طريقة حجز مفعّلة لهذا الحساب حالياً');return;}
    openPurchasePage(
        '<div class="purchase-modal-head rima-purchase-heading"><div class="rima-heading-main"><h2 id="reservationHeading">اختر طريقة الحجز</h2></div></div>'+
        '<form id="accountOrder" aria-label="نموذج حجز الحساب">'+
        '<section id="reservationMethodStep" class="purchase-block rima-method-step">'+
        '<p class="purchase-mini-hint">اختر طريقة الحجز المناسبة. ستظهر لك الخانات الخاصة بها بعد الاختيار.</p>'+
        '<div class="purchase-choice-grid rima-method-grid">'+choices+'</div></section>'+
        '<section id="reservationDetailsStep" class="rima-purchase-details-step hidden">'+
        '<div class="rima-details-top"><button type="button" id="reservationBack" class="rima-back-arrow" aria-label="الرجوع">←</button><h3 class="purchase-section-title">أكمل بيانات الحجز</h3></div><button type="button" id="reservationAutoScroll" class="rima-reservation-auto-scroll"><span class="rima-auto-scroll-icon" aria-hidden="true">↓</span><span class="rima-auto-scroll-copy"><b>اضغط هنا</b><small>للوصول إلى بيانات الشحن</small></span><span class="rima-auto-scroll-arrow" aria-hidden="true">⌄</span></button>'+
        '<div id="reservationPlayerCard" class="purchase-block rima-player-card hidden"><div class="rima-player-card-head"><span class="rima-player-card-icon">🎮</span><span class="rima-player-card-titles"><b>الحساب الذي ستُشحن فيه</b><small>معرّف اللاعب داخل اللعبة · Player ID</small></span><span class="rima-player-card-tag">معلومات الشحن</span></div><div class="rima-player-id-display"><span class="rima-player-id-label">PLAYER ID</span><strong dir="ltr">'+esc(playerId)+'</strong><button type="button" id="copyReservationPlayer" class="rima-player-copy-button"><span aria-hidden="true">⧉</span> نسخ ID</button></div><p class="rima-player-card-note">تأكد من رقم المعرّف قبل تأكيد الحجز.</p></div>'+
        '<div id="reservationSelectedSummary" class="rima-selected-summary"></div>'+
         '<div id="reservationRechargeDetails" class="purchase-block rima-purchase-recharge-panel hidden"><h3 class="purchase-section-title"><span>02</span> معلومات التعبئة</h3><p class="purchase-mini-hint">الخانات المعلّمة بـ * إجبارية. أدخل كود التعبئة وحدد القيمة المطابقة له.</p><div class="rima-code-warning">تأكد أن كود التعبئة صحيح ومطابق للشبكة المختارة.</div><div class="field"><label id="reservationRechargeCodeLabel" for="reservationRechargeCode">كود التعبئة <b class="required-star">*</b></label><input id="reservationRechargeCode" inputmode="numeric" autocomplete="off" maxlength="40" pattern="[0-9]{4,40}" placeholder="أدخل كود التعبئة" dir="ltr" required></div><div class="field"><label for="reservationRechargeAmount">قيمة التعبئة <b class="required-star">*</b></label><select id="reservationRechargeAmount" required></select></div></div>' +
        '<div class="field proof-field reserve-proof-field"><div class="rima-proof-heading"><span class="rima-proof-icon">▧</span><span class="rima-proof-title-wrap"><b class="proof-field-title">صورة إثبات الشحن</b><small>أرفق صورة واضحة لعملية التعبئة إن توفرت.</small></span><span class="rima-proof-optional">اختياري</span></div>'+
        '<label class="proof-upload-card reserve-proof-upload" for="reservationProofInput"><span class="proof-upload-icon" aria-hidden="true">↥</span>'+
        '<span class="proof-upload-copy"><strong id="reservationProofName">اضغط هنا لاختيار صور التعبئة</strong><small>يمكنك اختيار عدة صور · JPG أو PNG أو WEBP</small></span>'+
        '<span class="proof-upload-action">اختيار صور</span><input id="reservationProofInput" class="proof-file-input" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>'+
        '<button type="button" class="proof-add-more" id="reservationProofAddMore">＋ إضافة صور أخرى</button><div id="reservationProofFiles" class="proof-selected-files"></div>' +
        '<div id="reservationProofPreview" class="reserve-proof-preview hidden"></div><p id="reservationProofError" class="reserve-proof-error" role="alert">لم تُرفق صورة الإثبات. يمكنك إرسال الطلب بدونها، لكن إرفاقها يساعد الإدارة على مراجعته بسرعة أكبر.</p>'+
        '<p class="proof-hint rima-proof-final-hint"><b>ملاحظة:</b> إثبات الشحن اختياري، ويمكنك تأكيد الحجز حتى بدون إرفاق صورة.</p></div>'+
        '<div class="notice purchase-review-note">راجع بيانات الحجز قبل التأكيد. لا تشارك كلمة مرور حسابك مع أي شخص.</div>'+
        '<div class="purchase-footer"><button class="primary-button purchase-submit" type="submit">تأكيد وإرسال طلب الحجز ✦</button><p class="muted purchase-security">إثبات الشحن اختياري، ولا نطلب كلمة مرور حسابك.</p></div></section></form>'
    );
    const form=$('#accountOrder');
    const methodStep=$('#reservationMethodStep');
    const detailsStep=$('#reservationDetailsStep');
    const showDetails=radio=>{
        const method=methods.find(x=>x.key===radio.value);
        if(!method)return;
        methodStep.classList.add('hidden');
        detailsStep.classList.remove('hidden');
        const scroller=$('#accountPurchasePage .account-purchase-content');
        if(scroller)scroller.scrollTo({top:0,behavior:'smooth'});
        $('#reservationHeading').textContent='أكمل طلب الحجز';
        $('#reservationSelectedSummary').innerHTML='<span class="rima-summary-label">الطريقة المختارة</span><strong>'+method.label+'</strong><div class="rima-summary-meta"><span>قيمة الحجز: <b>'+method.amount.toLocaleString('fr-MA')+' '+method.unit+'</b></span>'+(method.key==='diamonds'?'':'<span>أدخل كود التعبئة وحدد القيمة المطابقة له.</span>')+'</div>';
        const playerCard=$('#reservationPlayerCard');
        if(playerCard)playerCard.classList.toggle('hidden',method.key!=='diamonds');
        const autoScrollButton=$('#reservationAutoScroll');
        if(autoScrollButton){
            const isDiamonds=method.key==='diamonds';
            autoScrollButton.querySelector('b').textContent='اضغط هنا';
            autoScrollButton.querySelector('small').textContent='للوصول إلى زر تأكيد الحجز';
            autoScrollButton.dataset.target=isDiamonds?'reservationPlayerCard':'reservationRechargeDetails';
        }
        const rechargeDetails=$('#reservationRechargeDetails');
        if(rechargeDetails){
            const needsRecharge=['orange','inwi'].includes(method.key);
            rechargeDetails.classList.toggle('hidden',!needsRecharge);
            $('#reservationRechargeCode').disabled=!needsRecharge;
            $('#reservationRechargeAmount').disabled=!needsRecharge;
            if(needsRecharge){
                const networkName=method.key==='inwi'?'Inwi':'Orange';
                $('#reservationRechargeCode').placeholder='أدخل كود '+(method.key==='inwi'?'اينوي':'أورونج');
                $('#reservationRechargeCodeLabel').innerHTML='كود تعبئة '+networkName+' <b class="required-star">*</b>';
                const values=method.key==='inwi'?[10,20,30,50,100]:[10,20,50,100];
                $('#reservationRechargeAmount').innerHTML=values.map(n=>'<option value="'+n+'">'+n+' DH</option>').join('');
                $('#reservationRechargeCode').value='';
            }
        }
    };
    form.querySelectorAll('[name="reservationMethod"]').forEach(radio=>radio.addEventListener('change',()=>showDetails(radio)));
    form.addEventListener('click',event=>{
        const choice=event.target.closest('.purchase-choice');
        if(!choice)return;
        const radio=choice.querySelector('[name="reservationMethod"]');
        if(radio&&!radio.checked){radio.checked=true;radio.dispatchEvent(new Event('change',{bubbles:true}));}
    });
    $('#reservationBack').onclick=()=>{
        detailsStep.classList.add('hidden');
        methodStep.classList.remove('hidden');
        setTimeout(()=>methodStep.scrollIntoView({behavior:'smooth',block:'start'}),80);
        $('#reservationHeading').textContent='اختر طريقة الحجز';
    };
    $('#reservationAutoScroll').onclick=()=>{
        const scroller=$('#accountPurchasePage .account-purchase-content');
        const submitButton=$('#accountOrder .purchase-submit');
        if(scroller){
            const targetTop=Math.max(0,scroller.scrollHeight-scroller.clientHeight);
            scroller.scrollTo({top:targetTop,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        }else if(submitButton){
            submitButton.scrollIntoView({behavior:'smooth',block:'end',inline:'nearest'});
        }
    };
    $('#copyReservationPlayer').onclick=async()=>{
        const button=$('#copyReservationPlayer');
        try{
            if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(playerId);
            else{
                const temp=document.createElement('textarea');temp.value=playerId;temp.setAttribute('readonly','');
                temp.style.position='fixed';temp.style.opacity='0';document.body.appendChild(temp);temp.select();
                const copied=document.execCommand('copy');temp.remove();if(!copied)throw new Error('Copy failed');
            }
            button.innerHTML='<span aria-hidden="true">✓</span> تم النسخ';button.classList.add('copied');toast('تم نسخ معرّف اللاعب بنجاح');
        }catch(error){toast('تعذر النسخ تلقائياً، يمكنك نسخ المعرّف يدوياً');}
    };
    const reservationProofInput=$('#reservationProofInput');
    let reservationProofSelection=[];
    $('#reservationProofAddMore').onclick=()=>reservationProofInput.click();
    reservationProofInput.addEventListener('change',event=>{
        const incoming=[...event.currentTarget.files],name=$('#reservationProofName'),card=event.currentTarget.closest('.proof-upload-card'),error=$('#reservationProofError'),preview=$('#reservationProofPreview');
        if(reservationProofSelection.length+incoming.length>8||incoming.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>8*1024*1024)){event.currentTarget.value='';toast('الحد الأقصى 8 صور، بصيغة JPG أو PNG أو WEBP وأقل من 8MB للصورة');return;}
        incoming.forEach(f=>{if(!reservationProofSelection.some(old=>old.name===f.name&&old.size===f.size&&old.lastModified===f.lastModified))reservationProofSelection.push(f)});
        const transfer=new DataTransfer();reservationProofSelection.forEach(f=>transfer.items.add(f));event.currentTarget.files=transfer.files;
        if(name)name.textContent=reservationProofSelection.length?'تم اختيار '+reservationProofSelection.length+' صور':'اضغط هنا لاختيار صور التعبئة';
        if(card)card.classList.toggle('has-file',!!reservationProofSelection.length);
        error.classList.remove('visible');preview.innerHTML='';preview.classList.add('hidden');
        $('#reservationProofFiles').innerHTML=reservationProofSelection.map(f=>'<span class="proof-file-chip">📷 '+esc(f.name)+'</span>').join('');
        if(reservationProofSelection.length){const img=document.createElement('img');img.alt='معاينة صور إثبات التعبئة';img.src=URL.createObjectURL(reservationProofSelection[0]);preview.appendChild(img);preview.classList.remove('hidden');}
    });
    form.onsubmit=async event=>{
        event.preventDefault();
        if(form.dataset.submitting==='true')return;
        const submit=form.querySelector('.purchase-submit');
        const selected=form.querySelector('[name="reservationMethod"]:checked')?.value;
        const selectedProofFiles=[...$('#reservationProofInput').files];
        let file=null;try{file=await combineProofImages(selectedProofFiles)}catch(error){toast(error.message||'تعذر تجهيز الصور');return;}
        const rechargeCode=$('#reservationRechargeCode')?.value.trim()||'';
        const rechargeAmount=Number($('#reservationRechargeAmount')?.value||0);
        if(!selected){toast('اختر طريقة الحجز أولاً');return;}
        if(['orange','inwi'].includes(selected)){
            const allowed=selected==='inwi'?[10,20,30,50,100]:[10,20,50,100];
            if(!/^[0-9]{4,40}$/.test(rechargeCode)||!allowed.includes(rechargeAmount)){
                toast('أدخل كود التعبئة الصحيح واختر القيمة المطابقة له.');
                $('#reservationRechargeCode')?.focus();return;
            }
        }
        if(!file){
            $('#reservationProofError').classList.add('visible');
            if(!await showReservationProofConfirm())return;
        }
        if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)){
            toast('الصورة يجب أن تكون JPG أو PNG أو WEBP وأقل من 8MB');return;
        }
        form.dataset.submitting='true';
        submit.disabled=true;
        submit.textContent='جاري إرسال طلب الحجز...';
        try{
            let proofPath=null;
            if(file){
                const ext=file.name.split('.').pop().toLowerCase();
                proofPath='order-proofs/reservation-'+createStoreId()+'.'+ext;
                const upload=await db.storage.from('account-proofs').upload(proofPath,file,{contentType:file.type,upsert:false});
                if(upload.error)throw upload.error;
            }
            const {data,error}=await db.rpc('create_account_reservation_v1',{
                p_account_id:a.id,p_customer_token:getToken(),p_device_id:deviceId,
                p_payment_method:selected,p_proof_path:proofPath,
                p_recharge_code:['orange','inwi'].includes(selected)?rechargeCode:null,
                p_recharge_amount:['orange','inwi'].includes(selected)?rechargeAmount:null
            });
            if(error||!data)throw (error||new Error('تعذر تسجيل الحجز.'));
            closePurchasePage();
            openModal('<section class="rima-reservation-success" dir="rtl">'+
                '<div class="rima-success-emblem" aria-hidden="true"><span>✓</span></div>'+
                '<span class="rima-success-kicker">RIMA STORE FF</span><h2>تم إرسال طلب الحجز بنجاح</h2>'+
                '<p>وصل طلبك إلى الإدارة، وهو الآن في انتظار المراجعة.</p>'+
                '<div class="rima-success-status"><span class="rima-success-status-dot"></span> الحجز قيد المراجعة</div>'+
                '<p class="rima-reservation-success-note">'+(file?'تم إرفاق صورة الإثبات، وهذا يساعد على مراجعة الطلب بسرعة أكبر. ':'لم تُرفق صورة الإثبات؛ إذا طُلب منك ذلك يمكنك التواصل مع المتجر لإرسالها. ')+'سيبقى الحساب ظاهراً إلى أن يتم قبول الحجز. سنرسل لك إشعاراً عند اتخاذ القرار.</p>'+
                '<button type="button" id="reservationDone" class="primary-button">حسناً</button></section>');
            $('#reservationDone').onclick=closeModal;
        }catch(error){
            console.error('Account reservation failed:',error);
            toast(error?.message||'تعذر إرسال طلب الحجز. حاول مرة أخرى.');
            submit.disabled=false;
            submit.textContent='تأكيد طلب الحجز ✦';
        }finally{
            form.dataset.submitting='false';
        }
    };
}
function rechargeRow(index,network='orange'){
    const amounts=network==='inwi'?[10,20,30,50,100]:[10,20,50,100];

    return `<div class="recharge-row">
        <div style="display:flex;justify-content:space-between;align-items:center">
            <b>كود التعبئة ${index+1}</b>
            <button type="button" class="remove-row" data-remove-recharge>حذف</button>
        </div>
        <div class="grid-two">
            <div class="field">
                <label>كود التعبئة (أرقام فقط) <b class="required-star">*</b></label>
                <input name="recharge_code[]" inputmode="numeric" pattern="[0-9]{4,40}" minlength="4" maxlength="40" required>
            </div>
            <div class="field">
                <label>قيمة التعبئة <b class="required-star">*</b></label>
                <select name="recharge_amount[]" required>
                    ${amounts.map(n=>`<option value="${n}">${n} DH</option>`).join('')}
                </select>
            </div>
        </div>
    </div>`;
}

function showAccountPurchase(a){
    if(!profile){showRegister();toast('أنشئ حساب المتجر أولاً لإرسال الطلب');return;}
    const o=a.purchase_options||{};
    let choices='';
    for(const k of ['orange','inwi','diamonds','membership']){
        const c=o[k]||{};
        const legacyEnabled=!Object.prototype.hasOwnProperty.call(o,k)&&!Object.keys(o).length
            &&((k==='orange'&&Number(a.price_orange||a.price)>0)||(k==='inwi'&&Number(a.price_inwi||a.price)>0));
        if(c.enabled!==true&&!legacyEnabled)continue;
        const label=k==='orange'?'🍋 Orange':k==='inwi'?'🍇 Inwi'
            :k==='diamonds'?'💎 شحن '+Number(c.quantity||0).toLocaleString('fr-MA')+' جوهرة'
            :'👑 عضوية '+(c.quantity||1)+' '+(c.period==='monthly'?'شهرية':'أسبوعية');
        const price=Number(c.price||((k==='orange'?a.price_orange:k==='inwi'?a.price_inwi:a.price)||0));
        const currency=c.currency||a.currency||'DH';
        const optionDetail=['diamonds','membership'].includes(k)
            ?(k==='diamonds'?Number(c.quantity||0).toLocaleString('fr-MA')+' جوهرة':(c.quantity||1)+' عضوية '+(c.period==='monthly'?'شهرية':'أسبوعية'))
            :(price>0?money(price,currency):'الثمن حسب العرض');
        choices+='<label class="choice purchase-choice purchase-choice-'+k+'"><input type="radio" name="option" value="'+k+'" required><span><b>'+label+'</b><small>'+optionDetail+'</small>'+(['diamonds','membership'].includes(k)?'<span class="rima-global-recommended">⭐ موصى بها لجميع الدول</span>':'')+'</span></label>';
    }
    const playerId=String(a.player_id||a.target_player_id||'1455230212');
    openPurchasePage(
        '<div class="purchase-modal-head rima-purchase-heading"><div class="rima-heading-main"><h2 id="rimaPurchaseHeading">اختر طريقة الشراء</h2></div><div id="rimaAutoScrollNotice" class="rima-auto-scroll-notice hidden" role="button" tabindex="0" aria-label="اضغط هنا للتمرير" aria-hidden="true"><span class="rima-auto-scroll-arrow">↓</span><b>اضغط هنا للتمرير</b></div></div>'
        +'<form id="accountOrder" aria-label="نموذج شراء الحساب" data-player-id="'+esc(playerId)+'">'
        +'<section id="purchaseMethodStep" class="purchase-block rima-method-step"><p class="purchase-mini-hint">اختَر طريقة الشراء المناسبة. ستظهر لك الخانات الخاصة بها بعد الاختيار.</p><div class="purchase-choice-grid rima-method-grid">'+(choices||'<p class="muted">لا توجد طرق شراء مفعّلة لهذا الحساب حالياً.</p>')+'</div>'
        +(!choices?'<div class="notice">يمكنك الرجوع واختيار حساب آخر.</div>':'')+'</section>'
        +'<section id="purchaseDetailsStep" class="rima-purchase-details-step hidden"><div class="rima-details-top"><button type="button" id="changePurchaseMethod" class="rima-back-arrow" aria-label="الرجوع">←</button><div class="purchase-block purchase-contact-block"><h3 class="purchase-section-title">معلومات التواصل</h3><div class="purchase-contact-grid"><div class="field"><label>طريقة التواصل <b class="required-star">*</b></label><select name="contactType" required><option value="whatsapp">🟢 WhatsApp</option></select></div><div class="field"><label id="contactLabel">رقم الهاتف الخاص بك على WhatsApp <b class="required-star">*</b></label><input name="contact" maxlength="30" inputmode="tel" placeholder="رقم الهاتف" required></div></div></div></div><div class="rima-selected-summary"><div id="selectedPurchaseSummary"></div></div>'
        +'<div id="playerArea" class="purchase-block rima-player-card hidden"><div class="player-id-heading"><span><b>الحساب الذي سيتم شحنه</b><small>تأكد من معرّف اللاعب قبل إرسال الطلب</small></span></div><div class="player-copy-row"><strong dir="ltr">'+esc(playerId)+'</strong><button type="button" class="btn ghost" id="copyPlayer"><span aria-hidden="true">⧉</span> نسخ ID</button></div><div class="rima-quantity-summary" id="rimaQuantitySummary"></div></div>'
        +'<div id="rechargeArea" class="purchase-block rima-purchase-recharge-panel hidden"><h3 class="purchase-section-title"><span>02</span> معلومات التعبئة</h3><p class="purchase-mini-hint">الخانات المعلّمة بنجمة (*) إجبارية. أدخل كود التعبئة وحدد قيمته قبل إرسال الطلب.</p><div class="rima-code-warning">تنبيه: يجب أن يكون كود التعبئة صحيحاً وكاملاً ومطابقاً للشبكة المختارة حتى نتمكن من معالجة طلبك.</div><div id="rechargeRows"></div><button type="button" class="secondary-button" id="addRecharge">＋ إضافة كود آخر</button></div>'
        +'<div id="proofArea" class="field hidden proof-field"><label class="proof-field-title">إثبات الشحن <small class="optional-mark">اختياري</small></label><label class="proof-upload-card" for="accountProofInput"><span class="proof-upload-icon" aria-hidden="true">↥</span><span class="proof-upload-copy"><strong id="proofFileName">أرفق صور إثبات الشحن</strong><small>يمكنك اختيار عدة صور · JPG أو PNG أو WEBP</small></span><span class="proof-upload-action">اختيار صور</span><input id="accountProofInput" class="proof-file-input" name="proof" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><button type="button" class="proof-add-more" id="accountProofAddMore">＋ إضافة صور أخرى</button><div id="accountProofFiles" class="proof-selected-files"></div><p class="proof-hint">إرفاق الصور اختياري، ويمكنك إضافة حتى 8 صور.</p></div>'
        +'<div id="paymentInfo" class="notice purchase-review-note">راجع معلوماتك جيداً قبل تأكيد الطلب. لا ترسل كلمة مرور حسابك.</div><div class="purchase-footer"><button class="primary-button purchase-submit" type="submit">تأكيد وإرسال الطلب ✦</button><p class="muted purchase-security">لن نطلب منك كلمة مرور حساب Free Fire أو بيانات بطاقتك.</p></div></section></form>'
    );
    const form=$('#accountOrder');
    if(!choices)return;
    const methodStep=$('#purchaseMethodStep'),detailsStep=$('#purchaseDetailsStep');
    const purchasePage=$('#accountPurchasePage');
    const playerArea=$('#playerArea'),rechargeArea=$('#rechargeArea'),proofArea=$('#proofArea');
    form.elements.namedItem('contactType').onchange=()=>{
        const ig=false;
        const input=form.elements.namedItem('contact');
        $('#contactLabel').textContent='رقم الهاتف الخاص بك على WhatsApp';
        input.placeholder=ig?'@username':'رقم الهاتف مع مفتاح الدولة';
        input.type=ig?'text':'tel';input.inputMode=ig?'text':'tel';
        input.pattern=ig?'@?[A-Za-z0-9._]{2,30}':'[+0-9 ()-]{8,20}';
    };
    const smoothScrollPurchaseDetails=()=>{
        const scroller=$('#accountPurchasePage .account-purchase-content');
        if(!scroller)return;
        const notice=$('#rimaAutoScrollNotice');
        const arrow=notice?.querySelector('.rima-auto-scroll-arrow');
        if(!notice||!arrow)return;
        const goingUp=arrow.textContent==='↑';
        const target=goingUp?0:Math.max(0,scroller.scrollHeight-scroller.clientHeight);
        scroller.scrollTo({top:target,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    };
    $('#rimaAutoScrollNotice')?.addEventListener('click',smoothScrollPurchaseDetails);
    const purchaseScroller=$('#accountPurchasePage .account-purchase-content');
    purchaseScroller?.addEventListener('scroll',()=>{
        const notice=$('#rimaAutoScrollNotice');
        if(!notice||notice.classList.contains('hidden'))return;
        const arrow=notice.querySelector('.rima-auto-scroll-arrow');
        const atBottom=purchaseScroller.scrollTop>=purchaseScroller.scrollHeight-purchaseScroller.clientHeight-50;
        arrow.textContent=atBottom?'⌃':'⌄';
    },{passive:true});
    const updateSelectedMethod=()=>{
        const selected=form.querySelector('[name=option]:checked')?.value||'';
        if(!selected)return;
        const cfg=o[selected]||{},needsPlayer=['diamonds','membership'].includes(selected),needsRecharge=['orange','inwi'].includes(selected);
        const quantity=Number(cfg.quantity||(selected==='diamonds'?0:1));
        const price=Number(cfg.price||((selected==='orange'?a.price_orange:selected==='inwi'?a.price_inwi:a.price)||0));
        const currency=cfg.currency||a.currency||'DH';
        const methodLabel=selected==='orange'?'🍋 Orange':selected==='inwi'?'🍇 Inwi':selected==='diamonds'?'شحن الجواهر':'العضوية';
        const quantityLabel=selected==='diamonds'?quantity.toLocaleString('fr-MA')+' جوهرة':selected==='membership'?quantity+' عضوية '+(cfg.period==='monthly'?'شهرية':'أسبوعية'):'';
        $('#selectedPurchaseSummary').innerHTML='<span class="rima-summary-label">الخدمة المطلوبة</span><strong>'+methodLabel+'</strong><div class="rima-summary-meta">'
            +(quantityLabel?'<span>الكمية المطلوبة: <b>'+quantityLabel+'</b></span>':'')
            +(!needsPlayer?'<span>المبلغ: <b>'+(price>0?money(price,currency):'حسب الاتفاق')+'</b></span>':'')
            +'</div>';
        $('#rimaQuantitySummary').textContent=quantityLabel?'الكمية المطلوبة: '+quantityLabel:'';
        methodStep.classList.add('hidden');detailsStep.classList.remove('hidden');
        $('#rimaPurchaseHeading').textContent='أكمل طلبك';
        const autoScrollNotice=$('#rimaAutoScrollNotice');
        autoScrollNotice.classList.remove('hidden','rima-auto-scroll-active');
        autoScrollNotice.setAttribute('aria-hidden','false');
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
            autoScrollNotice.classList.add('rima-auto-scroll-active');
        }));
        playerArea.classList.toggle('hidden',!needsPlayer);rechargeArea.classList.toggle('hidden',!needsRecharge);proofArea.classList.remove('hidden');
        if(needsRecharge){
            if(!$('#rechargeRows').children.length)$('#rechargeRows').innerHTML=rechargeRow(0,selected);
            else $('#rechargeRows').querySelectorAll('select').forEach(sel=>{
                const old=Number(sel.value),allowed=selected==='inwi'?[10,20,30,50,100]:[10,20,50,100];
                sel.innerHTML=allowed.map(n=>'<option value="'+n+'">'+n+' DH</option>').join('');
                if(allowed.includes(old))sel.value=String(old);
            });
        }
    };
    form.querySelectorAll('[name=option]').forEach(r=>r.addEventListener('change',updateSelectedMethod));
    // Make the whole payment option card reliably select its radio and run the same flow.
    form.addEventListener('click',event=>{
        const choice=event.target.closest('.purchase-choice');
        if(!choice||!form.contains(choice))return;
        const radio=choice.querySelector('[name=option]');
        if(!radio||radio.disabled)return;
        if(!radio.checked){
            radio.checked=true;
            radio.dispatchEvent(new Event('change',{bubbles:true}));
        }
    });
    $('#changePurchaseMethod').onclick=()=>{
        detailsStep.classList.add('hidden');methodStep.classList.remove('hidden');
        $('#rimaPurchaseHeading').textContent='اختر طريقة الشراء';
        const notice=$('#rimaAutoScrollNotice');
        notice.classList.remove('rima-auto-scroll-active');notice.classList.add('hidden');
        notice.setAttribute('aria-hidden','true');
        const purchaseContent=$('#accountPurchasePage .account-purchase-content');
        if(purchaseContent)purchaseContent.scrollTo({top:0,behavior:'smooth'});
    };
    $('#addRecharge').onclick=()=>{
        if($('#rechargeRows').children.length>=10){toast('الحد الأقصى 10 أكواد');return;}
        const selected=form.querySelector('[name=option]:checked')?.value||'orange';
        $('#rechargeRows').insertAdjacentHTML('beforeend',rechargeRow($('#rechargeRows').children.length,selected));
    };
    $('#rechargeRows').addEventListener('click',e=>{
        if(e.target.closest('[data-remove-recharge]')){
            if($('#rechargeRows').children.length>1)e.target.closest('.recharge-row').remove();
            else toast('يجب إدخال كود واحد على الأقل');
        }
    });
    $('#copyPlayer').onclick=async()=>{
        const value=playerId,button=$('#copyPlayer');
        try{
            if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(value);
            else{
                const temp=document.createElement('textarea');temp.value=value;temp.setAttribute('readonly','');
                temp.style.position='fixed';temp.style.opacity='0';document.body.appendChild(temp);temp.select();
                const copied=document.execCommand('copy');temp.remove();if(!copied)throw new Error('Copy command failed');
            }
            button.innerHTML='<span aria-hidden="true">✓</span> تم النسخ';button.classList.add('copied');toast('تم نسخ معرّف اللاعب بنجاح');
        }catch(error){toast('تعذر النسخ تلقائياً، يمكنك نسخ المعرّف يدوياً');}
    };
    const accountProofInput=$('#accountProofInput');
    let accountProofSelection=[];
    $('#accountProofAddMore').onclick=()=>accountProofInput.click();
    accountProofInput.addEventListener('change',event=>{
        const incoming=[...event.currentTarget.files],name=$('#proofFileName'),card=event.currentTarget.closest('.proof-upload-card');
        if(accountProofSelection.length+incoming.length>8||incoming.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>8*1024*1024)){event.currentTarget.value='';toast('الحد الأقصى 8 صور، بصيغة JPG أو PNG أو WEBP وأقل من 8MB للصورة');return;}
        incoming.forEach(f=>{if(!accountProofSelection.some(old=>old.name===f.name&&old.size===f.size&&old.lastModified===f.lastModified))accountProofSelection.push(f)});
        const transfer=new DataTransfer();accountProofSelection.forEach(f=>transfer.items.add(f));event.currentTarget.files=transfer.files;
        if(name)name.textContent=accountProofSelection.length?'تم اختيار '+accountProofSelection.length+' صور':'أرفق صور إثبات الشحن';
        if(card)card.classList.toggle('has-file',!!accountProofSelection.length);
        $('#accountProofFiles').innerHTML=accountProofSelection.map(f=>'<span class="proof-file-chip">📷 '+esc(f.name)+'</span>').join('');
    });
    form.onsubmit=async e=>{
        if(form.dataset.submitting==='true'){
            e.preventDefault();
            return;
        }
        form.dataset.submitting='true';
        try{
            await submitAccountOrder(e,a);
        }catch(error){
            console.error('Purchase request failed:',error);
            const button=form.querySelector('.purchase-submit');
            if(button){
                button.disabled=false;
                button.textContent='تأكيد وإرسال الطلب ✦';
            }
            toast('وقع مشكل مؤقت أثناء إرسال الطلب. حاول مرة أخرى.');
        }finally{
            form.dataset.submitting='false';
        }
    };
}

async function submitAccountOrder(e,a){
    e.preventDefault();

    const f=e.currentTarget;
    const selected=f.elements.namedItem('option')?.value;
    const cfg=(a.purchase_options||{})[selected]||{};
    const contactInput=f.elements.namedItem('contact');
    const rawContact=contactInput.value.trim();
    const contactType=f.elements.namedItem('contactType').value;
    const contact=`WhatsApp: ${rawContact}`;

    const submitButton=f.querySelector('.purchase-submit');
    const restoreSubmitButton=()=>{if(submitButton){submitButton.disabled=false;submitButton.textContent='تأكيد وإرسال الطلب ✦';}};
    if(!selected||!rawContact){toast('أكمل معلومات التواصل واختر طريقة الدفع أولاً');contactInput?.focus();return;}

    let recharges=[];

    if(['orange','inwi'].includes(selected)){
        const codes=[...f.querySelectorAll('[name="recharge_code[]"]')];
        const amounts=[...f.querySelectorAll('[name="recharge_amount[]"]')];
        const allowed=selected==='orange'?[10,20,50,100]:[10,20,30,50,100];

        if(!codes.length||codes.length!==amounts.length||codes.some((x,i)=>
            !/^[0-9]{4,40}$/.test(x.value.trim())||!allowed.includes(Number(amounts[i].value))
        )){
            toast('تحقق من جميع أكواد الروشار وقيمها');
            return;
        }

        recharges=codes.map((x,i)=>({
            network:selected,
            recharge_code:x.value.trim(),
            amount:Number(amounts[i].value)
        }));
    }

    let proofUrl=null;
    const selectedProofFiles=[...f.elements.namedItem('proof').files];
    let file=null;try{file=await combineProofImages(selectedProofFiles)}catch(error){toast(error.message||'تعذر تجهيز الصور');restoreSubmitButton();return;}

    if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)){
        toast('الصورة يجب أن تكون JPG أو PNG أو WEBP وأقل من 8MB');
        return;
    }
    if(submitButton){submitButton.disabled=true;submitButton.textContent='جاري إرسال الطلب...';}

    if(file){
        const ext=file.name.split('.').pop().toLowerCase();
        const path=`order-proofs/${createStoreId()}.${ext}`;

        const up=await db.storage.from('account-proofs').upload(path,file,{
            contentType:file.type,
            upsert:false
        });

        if(up.error){
            toast('تعذر رفع الإثبات: '+up.error.message);
            restoreSubmitButton();
            return;
        }

        proofUrl=path;
    }

    const quantity=['diamonds','membership'].includes(selected)?Number(cfg.quantity||1):null;

    const price=Number(
        cfg.price||(['orange','inwi'].includes(selected)
            ?(selected==='orange'?a.price_orange:a.price_inwi)
            :a.price)||0
    );

    const currency=cfg.currency||a.currency||'DH';

    const label=selected==='diamonds'
        ?'جواهر'
        :selected==='membership'
            ?`عضوية ${quantity} ${cfg.period==='monthly'?'شهرية':'أسبوعية'}`
            :selected==='orange'
                ?'Orange المغرب'
                :'Inwi المغرب';

    const payload={
        account_id:a.id,
        account_title:a.title,
        selected_option:label,
        option_key:selected,
        quantity,
        price,
        currency,
        buyer_name:profile.name,
        buyer_contact:contact,
        player_id:['diamonds','membership'].includes(selected)?(f.dataset.playerId||'1455230212'):null,
        payment_method:['orange','inwi'].includes(selected)?selected:'manual_review',
        proof_url:proofUrl,
        customer_token:getToken(),
        status:'pending',
        recharges
    };

    const {data,error}=await db.rpc('create_account_purchase_order_v9',{
        p_payload:payload
    });

    if(error||!data){
        toast(error?.message||'تعذر تسجيل الطلب');
        restoreSubmitButton();
        return;
    }

    const id=typeof data==='object'?(data.id||data[0]?.id):data;
    pendingPaymentMethod=null;

    openModal(`
        <section class="rima-order-success" dir="rtl">
            <div class="rima-success-emblem" aria-hidden="true"><span>✓</span></div>
            <span class="rima-success-kicker">RIMA STORE FF</span>
            <h2>تم استلام طلبك بنجاح</h2>
            <p class="rima-success-lead">شكراً لثقتك بنا. وصلنا طلبك وهو الآن في انتظار المراجعة.</p>
            <div class="rima-success-status"><span class="rima-success-status-dot"></span> الطلب قيد المراجعة</div>
            <div class="rima-success-order-box">
                <span>رقم الطلب الخاص بك</span>
                <div class="rima-success-order-number" dir="ltr">${esc(id)}</div>
                <button type="button" id="copyOrderNumber" class="rima-copy-order">نسخ رقم الطلب <span aria-hidden="true">⧉</span></button>
            </div>
            <div class="rima-success-next-step">
                <span class="rima-success-next-icon" aria-hidden="true">i</span>
                <p>احتفظ برقم الطلب، ويمكنك الرجوع إليه لمتابعة حالة طلبك ومعرفة آخر المستجدات.</p>
            </div>
            ${['diamonds','membership'].includes(selected)&&!proofUrl?'<div class="rima-success-proof-note">لم تُرفق صورة إثبات الشحن. تم استلام طلبك، ويمكنك التواصل مع المتجر إذا احتجت إلى إضافة توضيح.</div>':''}
            <button id="trackNow" class="primary-button rima-success-track">متابعة الطلب <span aria-hidden="true">←</span></button>
            <p class="rima-success-footer">RIMA STORE FF · شكراً لاختيارك متجرنا</p>
        </section>
    `);

    $('#copyOrderNumber').onclick=async()=>{
        const button=$('#copyOrderNumber');
        try{
            if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(String(id));
            else{
                const temp=document.createElement('textarea');
                temp.value=String(id);temp.setAttribute('readonly','');
                temp.style.position='fixed';temp.style.opacity='0';
                document.body.appendChild(temp);temp.select();
                const copied=document.execCommand('copy');temp.remove();
                if(!copied)throw new Error('Copy failed');
            }
            button.innerHTML='تم نسخ رقم الطلب <span aria-hidden="true">✓</span>';
            button.classList.add('is-copied');
        }catch(error){toast('تعذر النسخ، يمكنك تحديد رقم الطلب ونسخه يدوياً');}
    };

    $('#trackNow').onclick=()=>{
        closeModal();
        location.hash=`track/${id}/${getToken()}`;
    };
}

async function loadOffer(id){
    const {data:o,error}=await db.from('store_offers')
        .select('*')
        .eq('id',id)
        .eq('is_active',true)
        .single();

    if(error||!o){
        toast('العرض غير متوفر');
        return;
    }

    if(!profile){
        showRegister();
        return;
    }

    const player=o.target_player_id||'';

    openModal(`
        <h2>${esc(o.title)}</h2>
        <p class="muted">${esc(o.description||'')}</p>
        <p class="price">${esc(o.price||'')} ${esc(o.currency||'')}</p>
        ${o.quantity?`<p class="muted">الكمية: ${esc(o.quantity)}</p>`:''}
        ${o.period?`<p class="muted">نوع العضوية: ${o.period==='weekly'?'أسبوعية':'شهرية'}</p>`:''}
        <form id="offerOrder">
            <div class="field">
                <label>رقم الهاتف أو وسيلة التواصل</label>
                <input name="contact" required maxlength="100">
            </div>
            <div class="field">
                <label>معرّف اللاعب</label>
                <input name="player" maxlength="80" value="${esc(player)}" placeholder="أدخل ID اللاعب">
            </div>
            <label class="choice">
                <input type="radio" name="method" value="orange" required> Orange المغرب 🇲🇦
            </label>
            <label class="choice">
                <input type="radio" name="method" value="inwi" required> Inwi المغرب 🇲🇦
            </label>
            <div id="offerRecharge" class="field hidden">
                <h3>أكواد التعبئة</h3>
                <div id="offerRechargeRows"></div>
                <button type="button" class="secondary-button" id="addOfferRecharge">＋ إضافة كود آخر</button>
            </div>
            <div class="notice">بعد إرسال الطلب، ستتم مراجعته من طرف الإدارة. لا ترسل كلمة المرور أو معلومات البطاقة.</div>
            <button class="primary-button" type="submit">إتمام الدفع وإرسال الطلب</button>
        </form>
    `);

    const f=$('#offerOrder');

    f.querySelectorAll('[name=method]').forEach(r=>{
        r.onchange=()=>{
            const method=f.querySelector('[name=method]:checked').value;
            $('#offerRecharge').classList.remove('hidden');
            $('#offerRechargeRows').innerHTML=rechargeRow(0,method);
        };
    });

    $('#addOfferRecharge').onclick=()=>{
        const method=f.querySelector('[name=method]:checked')?.value||'orange';

        if($('#offerRechargeRows').children.length>=10){
            toast('الحد الأقصى 10 أكواد');
            return;
        }

        $('#offerRechargeRows').insertAdjacentHTML(
            'beforeend',
            rechargeRow($('#offerRechargeRows').children.length,method)
        );
    };

    $('#offerRechargeRows').addEventListener('click',e=>{
        if(e.target.closest('[data-remove-recharge]')){
            if($('#offerRechargeRows').children.length>1){
                e.target.closest('.recharge-row').remove();
            }else{
                toast('يجب إدخال كود واحد على الأقل');
            }
        }
    });

    f.onsubmit=async e=>{
        e.preventDefault();

        const method=f.querySelector('[name=method]:checked')?.value;
        const codes=[...f.querySelectorAll('[name="recharge_code[]"]')];
        const amounts=[...f.querySelectorAll('[name="recharge_amount[]"]')];
        const allowed=method==='inwi'?[10,20,30,50,100]:[10,20,50,100];

        if(!method||!codes.length||codes.length!==amounts.length||codes.some((x,i)=>
            !/^[0-9]{4,40}$/.test(x.value.trim())||!allowed.includes(Number(amounts[i].value))
        )){
            toast('تحقق من أكواد الروشار وقيمها');
            return;
        }

        const recharges=codes.map((x,i)=>({
            recharge_code:x.value.trim(),
            amount:Number(amounts[i].value)
        }));

        const {data,error}=await db.rpc('create_store_order_with_recharges',{
            p_offer_id:id,
            p_buyer_name:profile.name,
            p_buyer_contact:f.elements.namedItem('contact').value.trim(),
            p_player_id:f.elements.namedItem('player').value.trim()||null,
            p_payment_method:method,
            p_recharges:recharges,
            p_customer_token:getToken()
        });

        if(error||!data){
            toast(error?.message||'تعذر تسجيل الطلب');
            return;
        }

        const oid=typeof data==='object'?(data.id||data[0]?.id):data;

        openModal(`
            <h2>تم إرسال الطلب بنجاح ✅</h2>
            <p>رقم الطلب: <b>${esc(oid)}</b></p>
            <p class="muted">طلبك الآن قيد مراجعة الإدارة.</p>
            <button class="primary-button" id="trackOffer">متابعة الطلب</button>
        `);

        $('#trackOffer').onclick=()=>{
            closeModal();
            location.hash=`service-track/${oid}/${getToken()}`;
        };
    };
}

async function loadTracking(id,token,service=false){
    $('#app').innerHTML=`
        <section class="container" style="padding:35px 0">
            <a href="#home">← الرئيسية</a>
            <h1>متابعة طلبك 📦</h1>
            <div id="trackingResult" class="status-card">جاري تحميل حالة الطلب...</div>
        </section>
    `;

    const rpc=service?'get_store_order_status':'get_account_purchase_order_status';

    const {data,error}=await db.rpc(rpc,{
        p_order_id:id,
        p_customer_token:token||getToken()
    });

    let order=Array.isArray(data)?data[0]:data;

    if(error||!order){
        $('#trackingResult').innerHTML=`<p class="bad">تعذر تحميل الطلب: ${esc(error?.message||'رابط المتابعة غير صحيح')}</p>`;
        return;
    }

    const status=order.status||order.order_status||'pending';
    const accepted=status==='accepted';
    const rejected=status==='rejected';
    const statusText=accepted?'تم قبول طلبك بنجاح':rejected?'تم رفض الطلب':'طلبك قيد المراجعة';
    const statusIcon=accepted?'✓':rejected?'×':'…';
    const statusClass=accepted?'accepted':rejected?'rejected':'pending';
    const paymentName=order.payment_method==='orange'?'Orange المغرب':order.payment_method==='inwi'?'Inwi المغرب':order.payment_method||'';
    const detailRows=[
        order.selected_option?['الاختيار',esc(order.selected_option)]:null,
        order.quantity?['الكمية',esc(order.quantity)+' '+(order.option_key==='membership'?'عضوية':'جوهرة')]:null,
        order.price||order.offer_price?['المبلغ',esc(order.price||order.offer_price)+' '+esc(order.currency||'DH')]:null,
        paymentName?['طريقة الدفع',esc(paymentName)]:null,
        (order.reviewed_at||order.updated_at||order.created_at)?['آخر تحديث',esc(order.reviewed_at||order.updated_at||order.created_at)]:null
    ].filter(Boolean);
    $('#trackingResult').innerHTML=`
        <div class="rima-track-panel ${statusClass}">
            <div class="rima-track-status">
                <span class="rima-track-status-icon" aria-hidden="true">${statusIcon}</span>
                <div><small>حالة الطلب</small><h2>${statusText}</h2>
                <p>${accepted?'تمت مراجعة طلبك وقبوله من طرف الإدارة.':rejected?'تمت مراجعة الطلب وتحديث حالته.':'توصلنا بطلبك، وهو الآن في انتظار مراجعة الإدارة.'}</p></div>
            </div>
            <div class="rima-track-heading"><span>✦</span> تفاصيل الطلب <span>✦</span></div>
            <h3 class="rima-track-title">${esc(order.account_title||order.offer_title||'طلبك')}</h3>
            <div class="rima-track-details">
                ${detailRows.map(([label,value])=>`<div class="rima-track-row"><span>${label}</span><strong>${value}</strong></div>`).join('')}
            </div>
            ${order.admin_note?`<div class="rima-track-admin-note"><strong>رسالة الإدارة</strong><p>${esc(order.admin_note)}</p></div>`:''}
            ${accepted&&order.admin_note&&/رمز التأكيد: ([A-Z0-9]{8})/.test(order.admin_note)?`<button class="secondary-button" id="copyOrderCode" data-code="${order.admin_note.match(/رمز التأكيد: ([A-Z0-9]{8})/)[1]}">نسخ رمز التأكيد</button>`:''}
            <p class="rima-track-footnote">${accepted?'احتفظ بتفاصيل الطلب للرجوع إليها عند الحاجة.':rejected?'يمكنك مراجعة رسالة الإدارة لمعرفة التفاصيل.':'ستظهر هنا أي مستجدات فور تحديث الإدارة للحالة. لا ترسل طلباً مكرراً.'}</p>
            <a class="primary-button rima-track-notifications" href="#notifications">عرض الإشعارات 🔔</a>
        </div>
    `;
}

async function loadNotifications(){
    if(!profile){
        showRegister();
        return;
    }
    if(!db){
        $('#app').innerHTML='<section class="container notifications-page" style="padding:35px 0"><a href="#home">← الرئيسية</a><div class="rima-notice-empty"><span>✧</span><h3>تعذر الاتصال بخدمة الإشعارات</h3><p>تحقق من اتصال الإنترنت ثم أعد المحاولة.</p><button type="button" class="primary-button" onclick="location.reload()">إعادة المحاولة</button></div></section>';
        return;
    }

    $('#app').innerHTML=`
        <section class="container notifications-page" style="padding:35px 0">
            <a href="#home">← الرئيسية</a>
            <div class="section-heading rima-notice-hero">
                <div class="section-tag">RIMA STORE · NOTIFICATIONS</div>
                <h1>مركز إشعاراتك <span aria-hidden="true">✦</span></h1>
                <p>آخر تحديثات الطلبات والحسابات.</p>
            </div>
            <div id="rimaNoticeSummary" class="rima-notice-summary" aria-live="polite"></div>
            <div class="notification-tabs" role="group" aria-label="تصفية الإشعارات">
                <button type="button" class="notification-tab active" data-notification-filter="all">الكل</button>
                <button type="button" class="notification-tab" data-notification-filter="orders">الطلبات</button>
                <button type="button" class="notification-tab" data-notification-filter="admin">رسائل الإدارة</button>
                <button type="button" class="notification-tab" data-notification-filter="accounts">الحسابات الجديدة</button>
                <button type="button" class="notification-tab" data-notification-filter="discounts">التخفيضات</button>
            </div>
            <div id="noticeList"><p class="muted">جاري تحميل الإشعارات...</p></div>
        </section>
    `;

    // Record that the customer opened the notification center, without marking individual cards as read.
    db.rpc('mark_customer_notification_center_opened_v1',{p_customer_token:getToken()})
      .then(({data,error})=>{if(error||data!==true)console.warn('Notification center visit was not recorded',error)})
      .catch(error=>console.warn('Notification center visit receipt failed',error));
    const [{data,error},announcements,pollsResult,pinsResult]=await Promise.all([
        db.rpc('get_customer_notifications_v10',{p_customer_token:getToken()}),
        fetchStoreAnnouncements(),
        db.rpc('get_customer_polls_v1',{p_customer_token:getToken()}),
        db.rpc('get_customer_pinned_messages_v1',{p_customer_token:getToken()})
    ]);
    const polls=Array.isArray(pollsResult.data)?pollsResult.data:[];
    const pinnedMessages=Array.isArray(pinsResult.data)?pinsResult.data:[];

    const rows=Array.isArray(data)?data:(data?[data]:[]);
    const seenAnnouncements=getSeenAnnouncements();
    const seenCustomer=getSeenCustomerNotifications();

    const items=[
        ...announcements.map(n=>({
            kind:'announcement',
            id:String(n.id),
            created_at:n.created_at,
            account_id:n.account_id,
            account_title:n.account_title||'حساب جديد',
            category:n.category,
            category_label:n.category_label||(n.category==='girls'?'حسابات البنات':'حسابات الأولاد'),
            title:n.title||'تمت إضافة حساب جديد إلى المتجر',
            message:n.message||'تمت إضافة حساب جديد. اكتشف التفاصيل الآن.',
            is_read:seenAnnouncements.has(String(n.id))
        })),
        ...rows.map(n=>({
            kind:'order',
            id:String(n.id??n.notification_id??`${n.created_at||''}-${n.tracking_order_id||''}`),
            created_at:n.created_at,
            title:n.title||'تحديث بخصوص طلبك',
            message:n.message||'',
            admin_note:n.admin_note||'',
            tracking_order_id:n.tracking_order_id,
            order_kind:n.order_kind,
            order_id:n.order_id,
            event_type:n.event_type,
            is_read:n.is_read===true||seenCustomer.has(String(n.id??n.notification_id??`${n.created_at||''}-${n.tracking_order_id||''}`))
        }))
    ].sort((a,b)=>{
        const ta=Date.parse(a.created_at||'')||0;
        const tb=Date.parse(b.created_at||'')||0;
        return tb-ta;
    });

    // Opening the center is recorded for Admin analytics; individual notices stay unread until a detail link is opened.
    refreshNotifications();

    const renderItem=n=>{
        const unread=!n.is_read;
        const label=unread?'<span class="notification-new"><i aria-hidden="true"></i> جديد</span>':'<span class="notification-read-label">✓ تم الاطلاع</span>';
        const parsedDate=n.created_at?new Date(n.created_at):null;
        const date=n.created_at?esc(parsedDate&&!Number.isNaN(parsedDate.getTime())?parsedDate.toLocaleString('ar-MA',{dateStyle:'full',timeStyle:'short'}):n.created_at):'التاريخ غير متوفر';
        const dateMarkup=`<div class="rima-notice-date"><span aria-hidden="true">◷</span><span>${date}</span></div>`;

        if(n.kind==='announcement'){
            return `<article class="status-card store-announcement notification-card rima-notice-card rima-notice-account ${unread?'announcement-unread':''}" data-notification-kind="accounts" data-notification-id="${esc(n.id)}">
                <div class="rima-notice-card-top"><span class="rima-notice-icon" aria-hidden="true">✧</span><div class="rima-notice-top-copy"><span class="notification-kind">إعلان حساب جديد</span><small>أخبار المتجر وإضافاته</small></div>${label}</div>
                <div class="rima-notice-card-content">
                    <h3>${esc(n.title)}</h3>
                    <p class="rima-notice-message">${esc(n.message)}</p>
                    <div class="rima-notice-info-grid">
                        <div><small>القسم</small><strong>${esc(n.category_label)}</strong></div>
                        <div><small>الحساب</small><strong>${esc(n.account_title)}</strong></div>
                    </div>
                </div>
                ${dateMarkup}
                <div class="rima-notice-actions">
                    <a class="announcement-open" data-open-announcement="${esc(n.id)}" href="#account/${encodeURIComponent(n.account_id)}">عرض الحساب <span aria-hidden="true">←</span></a>
                </div>
            </article>`;
        }

        if(n.event_type==='discount_alert'){
            return `<article class="status-card notification-card rima-notice-card rima-discount-notice ${unread?'notification-unread':''}" data-notification-kind="discounts" data-notification-id="${esc(n.id)}" style="border:1px solid #e8c66f;background:linear-gradient(135deg,#fffaf0,#fff 58%,#f8f0ff);box-shadow:0 12px 30px rgba(180,135,45,.12)">
                <div class="rima-notice-card-top"><span class="rima-notice-icon" aria-hidden="true" style="background:#fff0c9;color:#9b6b12">🏷️</span><div class="rima-notice-top-copy"><span class="notification-kind" style="color:#94640d">عرض خاص من RIMA STORE</span><small>إشعار تخفيضات مميز</small></div>${label}</div>
                <div class="rima-notice-card-content"><h3>${esc(n.title||'تخفيض جديد')}</h3><p class="rima-notice-message">${esc(n.message||'يوجد تخفيض جديد في المتجر.')}</p></div>
                ${dateMarkup}
                <div class="rima-notice-actions"><a class="announcement-open" href="#accounts">اكتشف التخفيضات والحسابات <span aria-hidden="true">←</span></a></div>
            </article>`;
        }
        const orderText=`${n.title||''} ${n.message||''} ${n.admin_note||''}`.toLowerCase();
        const rejected=/رفض|مرفوض|rejected|declined/.test(orderText);
        const accepted=!rejected&&/قبول|مقبول|تمت الموافقة|accepted|approved/.test(orderText);
        const statusMarkup=rejected
            ?'<span class="rima-order-status is-rejected">✕ مرفوض</span>'
            :accepted?'<span class="rima-order-status is-accepted">✓ مقبول</span>':'';
        if(n.event_type==='admin_broadcast'||n.order_kind==='admin_broadcast'){
            return `<article class="status-card notification-card rima-notice-card rima-admin-broadcast ${unread?'notification-unread':''}" data-notification-kind="admin" data-notification-id="${esc(n.id)}">
                <div class="rima-broadcast-frame">
                    <div class="rima-broadcast-top">
                        <span class="rima-broadcast-seal" aria-hidden="true">R</span>
                        <div class="rima-broadcast-heading">
                            <span class="rima-broadcast-eyebrow">رسالة رسمية من الإدارة</span>
                            <small>RIMA STORE FF · تواصل مباشر</small>
                        </div>
                        <span class="rima-broadcast-tag">إعلان عام ✦</span>
                    </div>
                    <div class="rima-broadcast-divider"><span>✦</span></div>
                    <div class="rima-broadcast-content">
                        <h3>${esc(n.title||'إشعار من إدارة RIMA STORE')}</h3>
                        <p class="rima-notice-message">${esc(n.message||'')}</p>
                    </div>
                    <div class="rima-broadcast-footer">
                        <span>صادرة عن إدارة RIMA STORE FF</span>
                        <span>${date}</span>
                    </div>
                </div>
                <div class="rima-broadcast-read-state">${label}</div>
            </article>`;
        }

        if(n.order_kind==='account_reservation'){
            const waiting=n.event_type==='waiting_reminder';
            const reservationStatus=waiting?'<span class="rima-order-status">◷ قيد المراجعة</span>':statusMarkup;
            return '<article class="status-card notification-card notification-order rima-notice-card rima-notice-order rima-reservation-notice '+(unread?'notification-unread':'')+' '+(rejected?'order-rejected':accepted?'order-accepted':'order-pending')+'" data-notification-kind="orders" data-notification-id="'+esc(n.id)+'">'+
                '<div class="rima-notice-card-top"><span class="rima-notice-icon rima-notice-order-icon" aria-hidden="true">✦</span><div class="rima-notice-top-copy"><span class="notification-kind">'+(waiting?'تذكير بخصوص الحجز':'تحديث حجز الحساب')+'</span><small>RIMA STORE</small></div><div class="rima-order-labels">'+reservationStatus+label+'</div></div>'+
                '<div class="rima-notice-card-content"><h3>'+esc(n.title)+'</h3><p class="rima-notice-message">'+esc(n.message||'يوجد تحديث بخصوص حجزك.')+'</p>'+
                (n.admin_note?'<div class="rima-notice-admin-message"><strong>رسالة الإدارة</strong><p>'+esc(n.admin_note)+'</p></div>':'')+'</div>'+
                dateMarkup+'<div class="rima-notice-actions">'+(accepted?'<a class="announcement-open" href="#reservations">عرض حساباتي المحجوزة ←</a>':'')+'</div></article>';
        }
        const waiting=n.event_type==='waiting_reminder';
        return `<article class="status-card notification-card notification-order rima-notice-card rima-notice-order ${unread?'notification-unread':''} ${rejected?'order-rejected':accepted?'order-accepted':'order-pending'}" data-notification-kind="orders" data-notification-id="${esc(n.id)}">
            <div class="rima-notice-card-top"><span class="rima-notice-icon rima-notice-order-icon" aria-hidden="true">♧</span><div class="rima-notice-top-copy"><span class="notification-kind">${waiting?'تذكير بخصوص الطلب':'تحديث الطلب'}</span><small>RIMA STORE</small></div><div class="rima-order-labels">${waiting?'<span class="rima-order-status">◷ قيد المراجعة</span>':statusMarkup}${label}</div></div>
            <div class="rima-notice-card-content">
                <h3>${esc(n.title)}</h3>
                <p class="rima-notice-message">${esc(n.message||'يوجد تحديث جديد بخصوص طلبك.')}</p>
                ${n.admin_note?`<div class="rima-notice-admin-message"><strong><span aria-hidden="true">✦</span> تفاصيل ورسالة الإدارة</strong><p>${esc(n.admin_note)}</p></div>`:''}
            </div>
            ${dateMarkup}
            <div class="rima-notice-actions">
                ${n.tracking_order_id?`<a class="announcement-open" data-open-customer-notification="${esc(n.id)}" href="#${n.order_kind==='service_order'?'service-track':'track'}/${encodeURIComponent(n.tracking_order_id)}/${getToken()}">عرض تفاصيل الطلب <span aria-hidden="true">←</span></a>`:''}
                
            </div>
        </article>`;
    };

    const list=$('#noticeList');
    const unreadCount=items.filter(item=>!item.is_read).length;
    const summary=$('#rimaNoticeSummary');
    if(summary)summary.innerHTML=`
        <div class="rima-notice-stat"><span class="rima-notice-stat-icon">✉</span><div><strong>${items.length}</strong><small>إجمالي الإشعارات</small></div></div>
        <div class="rima-notice-stat"><span class="rima-notice-stat-icon rima-notice-stat-new">✦</span><div><strong>${unreadCount}</strong><small>إشعارات جديدة</small></div></div>
        <div class="rima-notice-stat"><span class="rima-notice-stat-icon rima-notice-stat-done">✓</span><div><strong>${items.length-unreadCount}</strong><small>تمت قراءتها</small></div></div>`;
    const pinnedMarkup=pinnedMessages.map(m=>`<article class="rima-pinned-message rima-pinned-${esc(m.kind||'notice')}"><div class="rima-pinned-kicker">📌 رسالة مثبتة من الإدارة</div><h3>${esc(m.title||'إعلان من الإدارة')}</h3><p>${esc(m.message||'')}</p><small>${esc(m.created_at||'')}</small></article>`).join('');
    const pollsMarkup=polls.map(p=>{
        const options=Array.isArray(p.options)?p.options:[];
        const voted=!!p.selected_option_id;
        const selected=options.find(o=>String(o.id)===String(p.selected_option_id));
        return `<article class="rima-poll-card ${voted?'is-voted':''}" data-poll-id="${esc(p.id)}"><div class="rima-poll-kicker">✦ تصويت RIMA STORE FF</div><h3>${esc(p.title)}</h3><p>${esc(p.question)}</p>${voted?`<div class="rima-poll-locked">✓ تم تسجيل اختيارك: <strong>${esc(selected?.label||'اختيارك')}</strong><br><small>ملاحظة: يمكنك التصويت مرة واحدة فقط ولا يمكن تغيير اختيارك.</small></div>`:options.map(o=>`<label class="rima-poll-option"><input type="radio" name="poll-${esc(p.id)}" value="${esc(o.id)}"><span>${esc(o.label)}</span></label>`).join('')+`<button class="rima-poll-submit" type="button" data-submit-poll="${esc(p.id)}">إرسال التصويت</button><small class="rima-poll-note">اختيار واحد فقط، ولا يمكن تغييره بعد الإرسال.</small>`}</article>`;
    }).join('');
    const ordinaryMarkup=items.length?items.map(renderItem).join(''):(error
        ?`<div class="rima-notice-empty"><span>✧</span><h3>لم نتمكن من تحميل الإشعارات</h3><p>${esc(error.message)}</p><small>حاول تحديث الصفحة بعد قليل.</small></div>`
        :'<div class="rima-notice-empty"><span>✧</span><h3>لا توجد إشعارات حالياً</h3><p>عندما يصلك تحديث جديد أو تتم إضافة حساب، ستجده هنا بتفاصيله.</p><small>نحن هنا لإبقائك على اطلاع دائم.</small></div>');
    list.innerHTML=pinnedMarkup+pollsMarkup+ordinaryMarkup;
    list.querySelectorAll('[data-submit-poll]').forEach(button=>button.addEventListener('click',async()=>{
        const pollId=button.dataset.submitPoll;
        const card=button.closest('[data-poll-id]');
        const choice=card?.querySelector('input[type="radio"]:checked');
        if(!choice){toast('اختار جواباً واحداً قبل الإرسال.');return}
        button.disabled=true;button.textContent='جارٍ تسجيل التصويت...';
        try{
            const {data,error}=await db.rpc('submit_customer_poll_vote_v1',{p_customer_token:getToken(),p_poll_id:pollId,p_option_id:choice.value});
            if(error)throw error;
            if(data!==true)throw new Error('قد تكون صوتت من قبل أو انتهى التصويت.');
            toast('تم تسجيل صوتك بنجاح.');
            await loadNotifications();
        }catch(e){console.warn('Poll vote failed',e);toast('لم يتم تسجيل التصويت. قد تكون اخترت سابقاً أو انتهى التصويت.');button.disabled=false;button.textContent='إرسال التصويت'}
    }));

    const applyFilter=filter=>{
        document.querySelectorAll('[data-notification-filter]').forEach(button=>button.classList.toggle('active',button.dataset.notificationFilter===filter));
        document.querySelectorAll('#noticeList [data-notification-kind]').forEach(card=>{
            card.classList.toggle('hidden',filter!=='all'&&card.dataset.notificationKind!==filter);
        });
    };

    document.querySelectorAll('[data-notification-filter]').forEach(button=>{
        button.onclick=()=>applyFilter(button.dataset.notificationFilter);
    });

    const markCardAsRead=async card=>{
        if(!card||card.dataset.readMarked==='1')return;
        const id=card.dataset.notificationId;
        if(card.dataset.notificationKind==='accounts'){
            markAnnouncementSeen(id);
        }else{
            try{
                const {data,error}=await db.rpc('mark_customer_notification_read_v1',{
                    p_customer_token:getToken(),
                    p_notification_id:id
                });
                if(error)throw error;
                if(data!==true)throw new Error('لم يتم تأكيد تسجيل قراءة الإشعار.');
                markCustomerNotificationSeen(id);
            }catch(error){
                console.warn('Could not mark customer notification as read:',error);
                toast('تعذر تسجيل قراءة الإشعار. تحقق من الاتصال وحاول مرة أخرى.');
                return;
            }
        }
        card.dataset.readMarked='1';
        card.classList.remove('announcement-unread','notification-unread');
        const fresh=card.querySelector('.notification-new');
        if(fresh)fresh.replaceWith(Object.assign(document.createElement('span'),{className:'notification-read-label',textContent:'✓ تم الاطلاع'}));
        refreshNotifications();
    };
    list.addEventListener('click',e=>{
        const detailLink=e.target.closest('[data-open-announcement],[data-open-customer-notification]');
        if(!detailLink)return;
        const card=detailLink.closest('[data-notification-id]');
        if(card)markCardAsRead(card);
    });

    refreshNotifications();
}

async function refreshNotifications(){
    if(!profile||!db)return;

    try{
        const [{data,error},announcements]=await Promise.all([
            db.rpc('get_customer_notifications_v10',{p_customer_token:getToken()}),
            fetchStoreAnnouncements()
        ]);

        if(error)console.warn('Customer notifications unavailable',error);
        const rows=Array.isArray(data)?data:(data?[data]:[]);
        const seenAnnouncements=getSeenAnnouncements();
        const seenCustomer=getSeenCustomerNotifications();
        const unreadAnnouncements=announcements.filter(n=>!seenAnnouncements.has(String(n.id))).length;
        const unreadCustomer=rows.filter(n=>{
            const id=String(n.id??n.notification_id??`${n.created_at||''}-${n.tracking_order_id||''}`);
            return n.is_read!==true&&!seenCustomer.has(id);
        }).length;
        const count=unreadAnnouncements+unreadCustomer;
        const badge=$('#notificationBadge');

        if(badge){
            badge.textContent=count;
            badge.classList.toggle('hidden',!count);
        }
    }catch(e){
        console.warn('Notification refresh failed',e);
    }
}
// Refresh the open customer notification center when the customer returns to the site.
// This makes admin-side deletions visible without requiring a manual page reload.
let lastNotificationPageSyncAt = 0;
function syncOpenNotificationPage(){
    if(!profile || location.hash.split('/')[0] !== '#notifications')return;
    const now=Date.now();
    if(now-lastNotificationPageSyncAt<1200)return;
    lastNotificationPageSyncAt=now;
    loadNotifications().catch(error=>console.warn('Notification page sync failed:',error));
}
document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)syncOpenNotificationPage();
});
window.addEventListener('focus',syncOpenNotificationPage);

async function route(){
    const accessOk=await checkAccess();
    if(!accessOk)return;

    // Record analytics in the background so navigation is not delayed by it.
    trackSiteVisit().catch(error=>console.warn('Visit tracking failed:',error));

    const [page,id,token]=location.hash.replace(/^#/,'').split('/');

    if(page&&!['accounts','girls','boys','account'].includes(page))pendingPaymentMethod=null;

    if((['accounts','girls','boys','account','offer','reservations'].includes(page)||(page==='services'&&id))&&!profile){
        pendingDestination=location.hash;
        showRegister();
        return;
    }

    if(!page||page==='home'){
        $('#app').innerHTML=$('#app').dataset.home||$('#app').innerHTML;
        await loadHome();
        return;
    }

    if(page==='accounts'){
        loadAccountCategories();
        return;
    }

    if(page==='girls'||page==='boys')return loadCategory(page);
    if(page==='services'&&!id){
        document.querySelector('#payment')?.scrollIntoView({behavior:'smooth',block:'start'});
        return;
    }
    if(page==='services')return loadServices(id);
    if(page==='notifications')return loadNotifications();
    if(page==='reservations')return loadCustomerReservations();
    if(page==='account')return loadAccount(id);
    if(page==='offer')return loadOffer(id);
    if(page==='track')return loadTracking(id,token);
    if(page==='service-track')return loadTracking(id,token,true);
}

// Make the gender category cards respond reliably to clicks/taps on every device.
document.addEventListener('click',event=>{
    const categoryCard=event.target.closest('[data-category-target]');
    if(!categoryCard)return;

    event.preventDefault();
    event.stopPropagation();

    const category=categoryCard.dataset.categoryTarget;
    if(!['girls','boys'].includes(category))return;

    const destination='#'+category;
    if(!profile){
        pendingDestination=destination;
        showRegister();
        return;
    }

    if(location.hash===destination){
        route();
    }else{
        location.hash=destination;
    }
},true);

// Ask customers to save their name before opening account or payment actions.
document.addEventListener('click',e=>{
    const paymentCard=e.target.closest('[data-payment-method]');
    if(paymentCard){
        pendingPaymentMethod=paymentCard.dataset.paymentMethod;
        if(!profile){
            e.preventDefault();
            e.stopPropagation();
            pendingDestination='#accounts';
            showRegister();
        }
        return;
    }

    const link=e.target.closest('a[href^="#"]');
    if(!link)return;

    const href=link.getAttribute('href');
    if(href==='#payment'&&profile){
        e.preventDefault();
        document.querySelector('#payment')?.scrollIntoView({behavior:'smooth',block:'start'});
        return;
    }
    const gated=['#accounts','#girls','#boys','#payment','#services','#services/diamonds','#services/membership'];

    if(gated.includes(href)&&!profile){
        e.preventDefault();
        e.stopPropagation();
        pendingDestination=href;
        showRegister();
    }
});

// Restore saved theme; the theme control now lives inside the hamburger menu.
const savedTheme=safeStorage.getItem('rima_theme_v2');
// Start every visitor in dark mode once; ignore the old preference key so previous visitors also receive the new default.
if(savedTheme!=='light')document.body.classList.add('dark-mode');

const menuButton=$('#menuButton');
const navMenu=$('#navLinks');
const hideWelcomeMenuToggle=$('#menuHideWelcomeToggle');
const menuThemeToggle=$('#menuThemeToggle');

if(hideWelcomeMenuToggle){
    hideWelcomeMenuToggle.checked=isWelcomeHidden();
    hideWelcomeMenuToggle.addEventListener('change',()=>{
        safeStorage.setItem(hideWelcomeKey,hideWelcomeMenuToggle.checked?'1':'0');
        const current=$('#rimaWelcomeToast');
        if(hideWelcomeMenuToggle.checked&&current){
            clearTimeout(window.rimaWelcomeTimer);
            current.remove();
        }
        toast(hideWelcomeMenuToggle.checked?'تم إخفاء رسائل الترحيب.':'تم تفعيل رسائل الترحيب.');
    });
}
if(menuThemeToggle){
    const syncMenuThemeLabel=()=>{
        const dark=document.body.classList.contains('dark-mode');
        menuThemeToggle.textContent=dark?'☀️':'🌙';
        menuThemeToggle.setAttribute('aria-label',dark?'تفعيل الوضع الفاتح':'تفعيل الوضع الداكن');
        menuThemeToggle.setAttribute('title',dark?'تفعيل الوضع الفاتح':'تفعيل الوضع الداكن');
    };
    syncMenuThemeLabel();
    menuThemeToggle.addEventListener('click',()=>{
        document.body.classList.toggle('dark-mode');
        const dark=document.body.classList.contains('dark-mode');
        safeStorage.setItem('rima_theme_v2',dark?'dark':'light');
        syncMenuThemeLabel();
    });
}

/* Resolve the menu shortcut before the floating hint uses it. */
const menuAppearanceHintButton=$('#menuAppearanceHintButton');

/* Small one-time appearance hint for visitors */
(function showAppearanceHint(){
    const dismissedKey='rima_appearance_hint_dismissed_v1';
    if(safeStorage.getItem(dismissedKey)==='1')return;
    if(document.getElementById('rimaAppearanceHint'))return;
    const hint=document.createElement('aside');
    hint.id='rimaAppearanceHint';
    hint.className='rima-appearance-hint';
    hint.setAttribute('role','note');
    hint.setAttribute('aria-label','تغيير مظهر الموقع');
    hint.innerHTML='<button type="button" class="rima-appearance-hint-close" aria-label="إغلاق">×</button><button type="button" class="rima-appearance-hint-action"><span class="rima-appearance-hint-icon" aria-hidden="true"></span><span class="rima-appearance-hint-copy">إذا واجهت مشكلة في الرؤية اضغط هنا<small>لتغيير مظهر الموقع</small></span></button>';
    const close=hint.querySelector('.rima-appearance-hint-close');
    const action=hint.querySelector('.rima-appearance-hint-action');
    const icon=hint.querySelector('.rima-appearance-hint-icon');
    const syncIcon=()=>{icon.textContent=document.body.classList.contains('dark-mode')?'☀️':'🌙';menuAppearanceHintButton?._syncAppearanceHintIcons?.()};
    close.addEventListener('click',()=>{
        safeStorage.setItem(dismissedKey,'1');
        hint.remove();
    });
    action.addEventListener('click',()=>{
        if(menuThemeToggle)menuThemeToggle.click();
        else{
            document.body.classList.toggle('dark-mode');
            safeStorage.setItem('rima_theme_v2',document.body.classList.contains('dark-mode')?'dark':'light');
        }
        syncIcon();
    });
    syncIcon();
    document.body.appendChild(hint);
})();


if(menuAppearanceHintButton){
    const menuAppearanceIcon=menuAppearanceHintButton.querySelector('.menu-appearance-hint-icon');
    const syncAppearanceHintIcons=()=>{
        const icon=document.body.classList.contains('dark-mode')?'☀️':'🌙';
        const floatingIcon=$('#rimaAppearanceHint .rima-appearance-hint-icon');
        if(menuAppearanceIcon)menuAppearanceIcon.textContent=icon;
        if(floatingIcon)floatingIcon.textContent=icon;
    };
    menuAppearanceHintButton.addEventListener('click',()=>{
        if(menuThemeToggle)menuThemeToggle.click();
        else{
            document.body.classList.toggle('dark-mode');
            safeStorage.setItem('rima_theme_v2',document.body.classList.contains('dark-mode')?'dark':'light');
        }
        syncAppearanceHintIcons();
    });
    menuAppearanceHintButton._syncAppearanceHintIcons=syncAppearanceHintIcons;
}

if(menuButton&&navMenu){
    menuButton.addEventListener('click',()=>{
        const open=navMenu.classList.toggle('active');
        menuButton.setAttribute('aria-expanded',open?'true':'false');
        menuButton.setAttribute('aria-label',open?'إغلاق الإعدادات':'فتح الإعدادات');
    });
}
document.querySelectorAll('#navLinks a').forEach(a=>
    a.addEventListener('click',()=>{
        navMenu?.classList.remove('active');
        menuButton?.setAttribute('aria-expanded','false');
    })
);
document.addEventListener('click',event=>{
    if(navMenu&&menuButton&&!navMenu.contains(event.target)&&!menuButton.contains(event.target)){
        navMenu.classList.remove('active');
        menuButton.setAttribute('aria-expanded','false');
    }
});
document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&navMenu&&menuButton){
        navMenu.classList.remove('active');
        menuButton.setAttribute('aria-expanded','false');
        menuButton.focus();
    }
});

const redot=$('#redotpayCard');

if(redot){
    const openRedotInfo=()=>openModal(`
        <h2>💳 RedotPay</h2>
        <p class="muted">طريقة الدفع هذه غير متاحة حالياً. المرجو اختيار Orange المغرب أو Inwi المغرب عند إتمام الطلب.</p>
        <button class="primary-button" id="redotOk">حسناً</button>
    `);
    redot.onclick=openRedotInfo;
    redot.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openRedotInfo();}};
}

document.addEventListener('click',e=>{
    if(e.target.id==='redotOk')closeModal();
});

const notificationBtn=$('#notificationBtn');

if(notificationBtn){
    notificationBtn.addEventListener('click',event=>{
        if(!profile){
            event.preventDefault();
            pendingDestination='#notifications';
            showRegister();
            return;
        }
    });
}

// The greeting emoji is now a compact inline control beside reserved accounts.
const floatingGreetingTools=$('#rimaGreetingTools');
if(floatingGreetingTools)floatingGreetingTools.remove();
$('#rimaKissInlineButton')?.addEventListener('click',()=>showKissMessage());

// Reveal animation is opt-in: if this script or its dependencies fail, the page stays visible.
document.documentElement.classList.add('js-reveal');
// Reveal the original homepage sections on scroll.
if('IntersectionObserver' in window){
    const revealObserver=new IntersectionObserver(
        entries=>entries.forEach(entry=>{
            if(entry.isIntersecting){
                entry.target.classList.add('show');
                revealObserver.unobserve(entry.target);
            }
        }),
        {threshold:.08}
    );

    document.querySelectorAll('.reveal').forEach(el=>revealObserver.observe(el));
}else{
    document.querySelectorAll('.reveal').forEach(el=>el.classList.add('show'));
}

// Preserve the landing markup for hash navigation.
const initialMarkup=$('#app').innerHTML;
$('#app').dataset.home=initialMarkup;

// Reliable delegated navigation for account and offer buttons on touch and desktop.
document.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target:null;
    if(!target)return;

    const accountButton=target.closest('[data-account]');
    if(accountButton){
        const accountId=accountButton.dataset.account;
        if(accountId){
            event.preventDefault();
            location.hash='account/'+encodeURIComponent(accountId);
        }
        return;
    }

    const offerButton=target.closest('[data-offer]');
    if(offerButton){
        const offerId=offerButton.dataset.offer;
        if(offerId){
            event.preventDefault();
            location.hash='offer/'+encodeURIComponent(offerId);
        }
    }
},true);

window.addEventListener('hashchange',route);

Promise.all([
    loadAppearance(),
    (async()=>{
        if(db&&profile?.token){
            const linked=await db.rpc('register_store_customer_device_v1',{
                p_customer_token:getToken(),
                p_device_id:deviceId
            });

            if(linked.error)console.warn('Could not link saved browser marker',linked.error);
        }

        return checkAccess();
    })()
]).then(async ([,accessOk])=>{
    if(!accessOk)return;

    if(profile?.name){
        await ensureProfileGender();
        const releaseIntroShown=await showRegisteredVersionIntro();
        if(!releaseIntroShown&&!hasShownWelcomeThisSession()){
            markWelcomeShownThisSession();
            showWelcome(profile.name,false,profile.gender);
        }
    }
    if(location.hash)route();
    else { await trackSiteVisit(); loadHome(); }
}).catch(error=>{
    console.error('Store initialization failed:',error);
    checkAccess();
});

refreshNotifications().catch(error=>console.warn('Initial notification refresh failed:',error));

setInterval(()=>{
    refreshNotifications().catch(error=>console.warn('Notification refresh failed:',error));
    syncOpenNotificationPage();
},45000);

document.addEventListener('click',async e=>{
    const b=e.target.closest('#copyOrderCode');
    if(!b)return;

    try{
        await navigator.clipboard.writeText(b.dataset.code);
        toast('تم نسخ الرمز');
    }catch(_){
        toast('تعذر النسخ؛ يمكنك تحديد الرمز ونسخه يدوياً');
    }
});
