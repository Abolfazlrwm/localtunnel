<p align="center">
  <img src=".github/logo.svg" width="88" alt="">
</p>

<h1 align="center">localtunnel</h1>

<p align="center" dir="rtl">
  سرور لوکال خود را برای تست و اشتراک‌گذاری در اینترنت در دسترس بگذارید.
</p>

<p align="center">
  <a href="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml"><img src="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/codeql.yml"><img src="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
  <a href="https://github.com/Abolfazlrwm/localtunnel/releases"><img src="https://img.shields.io/github/v/release/Abolfazlrwm/localtunnel" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Abolfazlrwm/localtunnel" alt="MIT license"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · فارسی
</p>

<div dir="rtl">

localtunnel به وب‌سروری که روی کامپیوتر شما اجرا می‌شود یک آدرس عمومی HTTPS می‌دهد. دیگران می‌توانند تغییرات شما را ببینند و سرویس‌هایی مثل درگاه پرداخت، GitHub یا ربات تلگرام به وب‌هوک شما می‌رسند؛ بدون اینکه به DNS دست بزنید یا چیزی را دیپلوی کنید.

این مخزن نسخهٔ نگهداری‌شدهٔ [localtunnel/localtunnel](https://github.com/localtunnel/localtunnel) است که آخرین نسخه‌اش (2.0.2) مال سال 2021 است. همان API و همان دستور <code dir="ltr">lt</code> را دارد و مستقیم جایگزین آن می‌شود. علاوه بر این یک اینسپکتور درخواست، لاگ زندهٔ درخواست‌ها، پشتیبانی از پروکسی و اتصال دوبارهٔ خودکار دارد؛ بخش [تفاوت با نسخهٔ اصلی](#تفاوت-با-نسخهٔ-اصلی) را ببینید.

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/screenshots/inspector-dark.png">
  <img src=".github/screenshots/inspector-light.png" alt="اینسپکتور درخواست‌ها که یک وب‌هوک GitHub را با هدرها و بدنهٔ JSON آن نشان می‌دهد">
</picture>

<div dir="rtl">

- آدرس عمومی HTTPS برای هر پورت محلی، با زیردامنهٔ ثابت اگر آزاد باشد
- اشتراک‌گذاری یک پوشه بدون راه‌اندازی وب‌سرور: <code dir="ltr">lt --serve ./dist</code>
- اینسپکتور درخواست در مرورگر: هدرها و بدنهٔ همهٔ درخواست‌ها و پاسخ‌ها، ارسال دوباره (Replay) و کپی به‌صورت دستور cURL
- لاگ زندهٔ درخواست‌ها در ترمینال و خروجی JSON برای اسکریپت‌ها
- محافظت از آدرس با رمز عبور و کد QR برای باز کردن آن روی گوشی
- کار در شبکه‌های فیلترشده با عبور تونل از پروکسی SOCKS5 یا HTTP
- اتصال دوبارهٔ خودکار بعد از ری‌استارت سرور، خواب کامپیوتر یا قطعی اینترنت
- پشتیبانی از سرور محلی HTTPS و بازنویسی هدر <code dir="ltr">Host</code> برای سرورهای توسعه مثل Vite
- API برای Node.js همراه با تایپ‌های TypeScript

## شروع سریع

به Node.js نسخهٔ 20 یا جدیدتر نیاز دارید.

</div>

```
$ npx --allow-git=root github:Abolfazlrwm/localtunnel --port 3000 --inspect

  localtunnel 3.2.0

  Forwarding  https://wise-dolphins-sing-4f2a.loca.lt -> http://localhost:3000
  Inspector   http://127.0.0.1:4040
  Password    203.0.113.7

  Press Ctrl+C to stop.

  14:02:11  200  GET         12 ms    1.4 kB  /
  14:02:12  200  GET          9 ms     211 B  /api/products?page=1
  14:02:19  200  POST         3 ms      17 B  /webhooks/github
```

<div dir="rtl">

از این لحظه هر کسی این آدرس را داشته باشد به سرور روی پورت 3000 شما دسترسی دارد، تا وقتی <code dir="ltr">lt</code> را با Ctrl+C متوقف کنید. هر درخواست در ترمینال نمایش داده می‌شود و جزئیات کاملش در [اینسپکتور](#اینسپکتور-درخواست).

npm نسخهٔ 12 به بعد فقط وقتی پکیج را از مخزن git نصب می‌کند که تنظیم <code dir="ltr">allow-git</code> اجازه بدهد. گزینهٔ <code dir="ltr">--allow-git=root</code> این اجازه را فقط برای همین پکیج می‌دهد و نسخه‌های قدیمی‌تر npm هم آن را می‌پذیرند.

## نصب

آخرین نسخهٔ منتشرشده، به‌صورت سراسری، برای دستور <code dir="ltr">lt</code>:

</div>

```
npm install -g --allow-remote=root https://github.com/Abolfazlrwm/localtunnel/releases/latest/download/localtunnel.tgz
```

<div dir="rtl">

یا آخرین وضعیت شاخهٔ main:

</div>

```
npm install -g --allow-git=root github:Abolfazlrwm/localtunnel
```

<div dir="rtl">

به‌عنوان وابستگی پروژه، با نسخهٔ مشخص. نام پکیج همان <code dir="ltr">localtunnel</code> است، پس <code dir="ltr">require('localtunnel')</code> بدون تغییر کار می‌کند:

</div>

```
npm install --allow-remote=root https://github.com/Abolfazlrwm/localtunnel/releases/download/v3.2.0/localtunnel-3.2.0.tgz
```

<div dir="rtl">

npm نسخهٔ 12 به بعد نصب از آدرس اینترنتی و مخزن git را فقط وقتی انجام می‌دهد که تنظیم‌های <code dir="ltr">allow-remote</code> و <code dir="ltr">allow-git</code> اجازه بدهند؛ مقدار <code dir="ltr">root</code> این اجازه را فقط برای پکیجی که نام می‌برید می‌دهد. در پروژه، خط <code dir="ltr">allow-remote=root</code> را هم به فایل <code dir="ltr">.npmrc</code> اضافه کنید؛ وگرنه <code dir="ltr">npm install</code> و <code dir="ltr">npm ci</code> بعدی از دریافت آن خودداری می‌کنند. نسخه‌های قدیمی‌تر npm هم این تنظیم‌ها را می‌پذیرند.

از روی سورس:

</div>

```
git clone https://github.com/Abolfazlrwm/localtunnel.git
cd localtunnel
npm install
npm link
```

<div dir="rtl">

## استفاده از خط فرمان

</div>

```
lt --port 8000
```

<div dir="rtl">

همین! برنامه به سرور تونل وصل می‌شود، تونل را می‌سازد و آدرس را چاپ می‌کند. تا وقتی <code dir="ltr">lt</code> در حال اجراست، آدرس کار می‌کند.

هر چقدر خواستید سرور محلی را ری‌استارت کنید؛ <code dir="ltr">lt</code> متوجه می‌شود و بعد از برگشتن سرور دوباره وصل می‌شود. در برابر خواب کامپیوتر و قطعی اینترنت هم مقاوم است: با فاصلهٔ فزاینده دوباره تلاش می‌کند و اگر سرور در این فاصله تونل را حذف کرده باشد، آن را با همان زیردامنه دوباره ثبت می‌کند.

چند مثال دیگر:

</div>

```
# درخواست زیردامنهٔ ثابت: https://myapp.loca.lt
lt --port 3000 --subdomain myapp

# دیدن درخواست‌ها در مرورگر، روی http://127.0.0.1:4040
lt --port 3000 --inspect

# اشتراک‌گذاری یک پوشه، بدون نیاز به سرور محلی
lt --serve ./dist

# پرسیدن نام کاربری و رمز عبور از بازدیدکننده‌ها
lt --port 3000 --auth admin:s3cret

# نمایش کد QR آدرس برای باز کردن روی گوشی
lt --port 3000 --qr

# عبور از پروکسی محلی SOCKS5
lt --port 3000 --proxy socks5://127.0.0.1:10808

# سرورهای توسعه‌ای که هدر Host را بررسی می‌کنند (Vite، webpack-dev-server، Django، Rails)
lt --port 5173 --local-host localhost

# سرور محلی HTTPS با گواهی self-signed
lt --port 8443 --local-https --allow-invalid-cert
```

<div dir="rtl">

### گزینه‌ها

| گزینه | توضیح |
| --- | --- |
| <code dir="ltr">-p</code>, <code dir="ltr">--port</code> | پورت محلی (اجباری، مگر با <code dir="ltr">--serve</code>؛ اگر داده نشود متغیر <code dir="ltr">PORT</code> خوانده می‌شود) |
| <code dir="ltr">-s</code>, <code dir="ltr">--subdomain</code> | درخواست این زیردامنه (پیش‌فرض: یک نام تصادفی) |
| <code dir="ltr">-h</code>, <code dir="ltr">--host</code> | سرور تونل (پیش‌فرض: <code dir="ltr">https://loca.lt</code>) |
| <code dir="ltr">--serve</code> | اشتراک‌گذاری فایل‌های این پوشه (اگر خالی باشد، پوشهٔ فعلی) به‌جای سرور محلی |
| <code dir="ltr">--auth</code> | پرسیدن نام کاربری و رمز عبور از بازدیدکننده‌ها، به شکل <code dir="ltr">user:password</code> (HTTP Basic) |
| <code dir="ltr">-i</code>, <code dir="ltr">--inspect</code> | اجرای اینسپکتور درخواست روی <code dir="ltr">http://127.0.0.1:4040</code>؛ با <code dir="ltr">--inspect &lt;port&gt;</code> پورت را خودتان انتخاب کنید |
| <code dir="ltr">--qr</code> | نمایش کد QR آدرس عمومی زیر بنر |
| <code dir="ltr">--proxy</code> | اتصال به سرور از طریق پروکسی SOCKS5 یا HTTP، مثلاً <code dir="ltr">socks5://127.0.0.1:10808</code> |
| <code dir="ltr">-l</code>, <code dir="ltr">--local-host</code> | وصل شدن به این hostname به‌جای localhost؛ هدر <code dir="ltr">Host</code> همهٔ درخواست‌ها هم به آن تغییر می‌کند |
| <code dir="ltr">--local-https</code> | سرور محلی HTTPS است |
| <code dir="ltr">--local-cert</code> | فایل گواهی (PEM) سرور محلی HTTPS |
| <code dir="ltr">--local-key</code> | فایل کلید گواهی سرور محلی HTTPS |
| <code dir="ltr">--local-ca</code> | فایل CA برای گواهی‌های self-signed |
| <code dir="ltr">--allow-invalid-cert</code> | گواهی سرور محلی HTTPS بررسی نشود |
| <code dir="ltr">-o</code>, <code dir="ltr">--open</code> | باز کردن آدرس تونل در مرورگر |
| <code dir="ltr">--print-requests</code> | لاگ هر درخواست؛ در ترمینال و با <code dir="ltr">--json</code> به‌طور پیش‌فرض روشن است و <code dir="ltr">--no-print-requests</code> خاموشش می‌کند |
| <code dir="ltr">--json</code> | خروجی به‌صورت یک شیء JSON در هر خط، برای اسکریپت‌ها |
| <code dir="ltr">--no-print-password</code> | رمز تونل loca.lt چاپ نشود |

فهرست کامل را با <code dir="ltr">lt --help</code> ببینید.

### متغیرهای محیطی

همهٔ گزینه‌ها را می‌توان با متغیر محیطی دارای پیشوند <code dir="ltr">LT&#95;</code> هم داد. برای نمونه در PowerShell:

</div>

```powershell
$env:LT_PROXY = "socks5://127.0.0.1:10808"
$env:LT_SUBDOMAIN = "myapp"
lt --port 3000
```

<div dir="rtl">

اگر پورت داده نشود، متغیر <code dir="ltr">PORT</code> خوانده می‌شود. متغیرهای دیگر بدون پیشوند، مثل <code dir="ltr">HOST</code> که برای سرور توسعه تنظیم کرده‌اید، نادیده گرفته می‌شوند.

### رمز تونل

وقتی کسی آدرس شما را با مرورگر باز می‌کند، loca.lt اول صفحه‌ای نشان می‌دهد و «رمز تونل» را می‌پرسد. این رمز همان IP عمومی‌ای است که تونل از آن باز شده و <code dir="ltr">lt</code> آن را بلافاصله بعد از آدرس چاپ می‌کند تا به بازدیدکننده‌ها بدهید.

وب‌هوک‌ها و برنامه‌ها اگر هدر <code dir="ltr">bypass-tunnel-reminder</code> (با هر مقداری) یا یک <code dir="ltr">User-Agent</code> غیرمرورگری بفرستند، این صفحه را نمی‌بینند. با <code dir="ltr">--no-print-password</code> رمز چاپ نمی‌شود.

### پروکسی و شبکه‌های فیلترشده

بعضی شبکه‌ها، از جمله اینترنت ایران، پورت‌هایی را که سرور تونل برای اتصال‌هایش استفاده می‌کند مسدود می‌کنند. در این حالت <code dir="ltr">lt</code> آدرس را چاپ می‌کند ولی باز کردنش به timeout می‌خورد. تونل را از پروکسی عبور دهید؛ مثلاً اگر v2rayN یا Clash دارید، آن را روشن کنید و آدرس پروکسی محلی‌اش را بدهید:

</div>

```
lt --port 3000 --proxy socks5://127.0.0.1:10808
```

<div dir="rtl">

ثبت تونل و همهٔ اتصال‌ها از پروکسی عبور می‌کنند و رمز تونل هم IP عمومی پروکسی خواهد بود. پروکسی با نام کاربری (<code dir="ltr">socks5://user:password@host:port</code>) و پروکسی HTTP (<code dir="ltr">http://host:port</code>) هم پشتیبانی می‌شوند. اگر VPN شما در حالت سراسری (TUN) است، به این گزینه نیازی ندارید.

### اشتراک‌گذاری پوشه

<code dir="ltr">lt --serve ./dist</code> یک پوشه را بدون وب‌سرور محلی به اشتراک می‌گذارد: <code dir="ltr">lt</code> یک فایل‌سرور کوچک روی یک پورت آزاد از 127.0.0.1 اجرا می‌کند و تونل را به آن وصل می‌کند. <code dir="ltr">lt --serve</code> به‌تنهایی پوشهٔ فعلی را به اشتراک می‌گذارد. برای هر پوشه <code dir="ltr">index.html</code> آن نمایش داده می‌شود و اگر نباشد، فهرست فایل‌ها. فایل‌ها با نوع محتوای درست، هدرهای کش که مرورگر را وادار به بررسی تغییرات می‌کنند و پشتیبانی از byte range (برای جلو و عقب بردن ویدیو و صدا) فرستاده می‌شوند.

فایل‌های نقطه‌دار مثل <code dir="ltr">.env</code> یا <code dir="ltr">.git</code> هرگز فرستاده نمی‌شوند (به‌جز <code dir="ltr">.well-known</code>، برای app link و بررسی‌های مشابه) و هیچ چیزی بیرون از پوشه هم، حتی از طریق symbolic link، فرستاده نمی‌شود. اینجا <code dir="ltr">--port</code> اختیاری است و پورت فایل‌سرور را تعیین می‌کند.

### محافظت با رمز عبور

<code dir="ltr">lt --port 3000 --auth admin:s3cret</code> از هر بازدیدکننده همین نام کاربری و رمز را می‌خواهد (احراز هویت HTTP Basic؛ مرورگر پنجرهٔ ورود نشان می‌دهد). درخواست‌های بدون آن از خود <code dir="ltr">lt</code> پاسخ <code dir="ltr">401</code> می‌گیرند و هرگز به سرور شما نمی‌رسند، ولی در لاگ و اینسپکتور دیده می‌شوند. هدر <code dir="ltr">Authorization</code> درخواست‌هایی که پذیرفته می‌شوند قبل از رسیدن به سرور شما حذف می‌شود، چون مخصوص تونل بوده؛ پس این گزینه با برنامه‌ای که خودش از احراز هویت Basic یا Bearer استفاده می‌کند جور نیست.

فرستنده‌های وب‌هوک معمولاً نام کاربری و رمز را داخل آدرس می‌پذیرند: <code dir="ltr">https://admin:s3cret@wise-dolphins-sing-4f2a.loca.lt/webhooks/github</code>. برای اینکه رمز در تاریخچهٔ ترمینال و فهرست پروسه‌ها دیده نشود، آن را با متغیر <code dir="ltr">LT&#95;AUTH</code> بدهید.

### کد QR

<code dir="ltr">lt --port 3000 --qr</code> کد QR آدرس عمومی را زیر بنر چاپ می‌کند. دوربین گوشی را رو به آن بگیرید تا سایت محلی‌تان روی گوشی باز شود. اینسپکتور هم همین کد را با دکمهٔ کنار آدرس نشان می‌دهد.

## اینسپکتور درخواست

<code dir="ltr">lt</code> را با <code dir="ltr">--inspect</code> اجرا کنید و آدرس <code dir="ltr">http://127.0.0.1:4040</code> را باز کنید. هر درخواستی که از تونل می‌گذرد همان لحظه آنجا نمایش داده می‌شود:

- متد، مسیر، کد وضعیت، زمان پاسخ و حجم، با فیلتر متنی و فیلتر کلاس وضعیت (2xx، 4xx و ...)؛
- هدرهای درخواست و پاسخ، پارامترهای query و 64 کیلوبایت اول هر بدنه. JSON مرتب و رنگی نمایش داده می‌شود، داده‌های فرم به‌صورت جدول، بدنه‌های فشرده با gzip و deflate و brotli باز می‌شوند و داده‌های باینری به‌صورت hex؛
- دکمهٔ **Replay** (یا کلید R) همان درخواست را با همان متد، هدرها و بدنه دوباره به سرور محلی شما می‌فرستد. برای امتحان دوبارهٔ یک وب‌هوک در حین رفع باگ، بدون اینکه فرستنده را دوباره درگیر کنید، عالی است؛
- دکمهٔ **Copy as cURL** یک دستور curl می‌دهد که همان درخواست را به آدرس عمومی می‌فرستد.

اینسپکتور 100 درخواست آخر را در حافظه نگه می‌دارد. فقط روی 127.0.0.1 گوش می‌دهد و فقط به درخواست‌هایی که برای localhost هستند جواب می‌دهد، پس کامپیوترهای دیگر و صفحه‌های وب نمی‌توانند آن را بخوانند. اگر پورت 4040 اشغال باشد، پورت آزاد بعدی را برمی‌دارد و آن را اعلام می‌کند؛ با <code dir="ltr">--inspect 5000</code> پورت مشخصی را بخواهید. صفحه از حالت روشن یا تیرهٔ سیستم پیروی می‌کند و با دکمهٔ ماه عوض می‌شود.

## لاگ درخواست‌ها و خروجی JSON

در ترمینال، <code dir="ltr">lt</code> برای هر درخواست یک خط چاپ می‌کند: زمان، کد وضعیت، متد، مدت، حجم پاسخ و مسیر. <code dir="ltr">--no-print-requests</code> این لاگ را خاموش می‌کند. وقتی خروجی به ترمینال نمی‌رود، <code dir="ltr">lt</code> همان خط قدیمی <code dir="ltr">your url is: ...</code> را چاپ می‌کند که اسکریپت‌های قبلی دنبالش هستند و درخواست‌ها را فقط با <code dir="ltr">--print-requests</code> لاگ می‌کند.

برای اسکریپت‌ها گزینهٔ <code dir="ltr">--json</code> هست: یک شیء JSON در هر خط برای آدرس، رمز تونل، هر درخواست و پیام‌ها، هشدارها و خطاها. هر خط یک <code dir="ltr">type</code> و یک <code dir="ltr">time</code> با قالب ISO 8601 دارد.

</div>

```
$ lt --port 3000 --json
{"type":"ready","time":"2027-01-02T10:32:01.512Z","url":"https://wise-dolphins-sing-4f2a.loca.lt","local":"http://localhost:3000","version":"3.2.0"}
{"type":"password","time":"2027-01-02T10:32:01.904Z","password":"203.0.113.7"}
{"type":"request","time":"2027-01-02T10:32:07.220Z","id":1,"method":"POST","path":"/webhooks/github","status":200,"duration":3,"requestSize":297,"responseSize":17}
```

<div dir="rtl">

مثلاً <code dir="ltr">lt --port 3000 --json | jq -c 'select(.type == "request")'</code> فقط درخواست‌ها را چاپ می‌کند.

## استفاده در کد

</div>

```js
const localtunnel = require('localtunnel');

(async () => {
  const tunnel = await localtunnel({ port: 3000, subdomain: 'myapp' });
  console.log(tunnel.url); // https://myapp.loca.lt

  tunnel.on('response', exchange => {
    console.log(exchange.method, exchange.path, exchange.status, `${exchange.duration} ms`);
  });
  tunnel.on('close', () => console.log('tunnel closed'));
})();
```

<div dir="rtl">

تایپ‌های TypeScript همراه پکیج هستند. فهرست کامل گزینه‌ها و رویدادها در [README انگلیسی](README.md#api) آمده است.

## تفاوت با نسخهٔ اصلی

- سرور پیش‌فرض <code dir="ltr">https://loca.lt</code> است. سرور پیش‌فرض قبلی، <code dir="ltr">localtunnel.me</code>، از بعضی شبکه‌ها در دسترس نیست و برنامه در این حالت بدون هیچ پیامی گیر می‌کرد.
- اینسپکتور درخواست در مرورگر (<code dir="ltr">--inspect</code>) با Replay و کپی به‌صورت cURL، لاگ زندهٔ درخواست‌ها در ترمینال و خروجی <code dir="ltr">--json</code>.
- <code dir="ltr">--serve</code> یک پوشه را به اشتراک می‌گذارد، <code dir="ltr">--auth</code> از آدرس با رمز عبور محافظت می‌کند و <code dir="ltr">--qr</code> کد QR آن را چاپ می‌کند.
- با <code dir="ltr">--proxy</code> ثبت تونل و همهٔ اتصال‌ها از پروکسی SOCKS5 یا HTTP عبور می‌کنند.
- اتصال‌های قطع‌شده با فاصلهٔ فزاینده دوباره برقرار می‌شوند و تونلی که سرور حذف کرده با همان زیردامنه دوباره ثبت می‌شود. نسخهٔ 2.0.2 در این حالت با خطای «connection refused» بسته می‌شد.
- خطاهای سرور گزارش می‌شوند. زیردامنهٔ نامعتبر قبلاً بی‌صدا تا ابد دوباره امتحان می‌شد.
- <code dir="ltr">--local-host</code> هدر <code dir="ltr">Host</code> همهٔ درخواست‌های یک اتصال keep-alive را عوض می‌کند. نسخهٔ 2.0.2 فقط درخواست اول را عوض می‌کرد و ممکن بود بدنهٔ باینری درخواست را خراب کند.
- <code dir="ltr">--local-https</code> بدون <code dir="ltr">--local-cert</code> و <code dir="ltr">--local-key</code> کار می‌کند (2.0.2 کرش می‌کرد) و خطاهای گواهی گزارش می‌شوند.
- CLI رمز تونل loca.lt را چاپ می‌کند، اگر زیردامنهٔ درخواستی گرفته شده باشد هشدار می‌دهد، با Ctrl+C تونل را می‌بندد و دیگر stack trace چاپ نمی‌کند.
- فقط متغیرهای محیطی با پیشوند <code dir="ltr">LT&#95;</code> (و <code dir="ltr">PORT</code>) خوانده می‌شوند. نسخهٔ 2.0.2 هر متغیری را که هم‌نام یک گزینه بود می‌خواند، پس <code dir="ltr">HOST=0.0.0.0</code> که برای سرور توسعه تنظیم شده بود <code dir="ltr">lt</code> را خراب می‌کرد.
- axios و openurl حذف شدند. وابستگی‌های زمان اجرا فقط <code dir="ltr">debug</code> و <code dir="ltr">yargs</code> هستند و آسیب‌پذیری شناخته‌شده‌ای ندارند؛ نسخهٔ 2.0.2 سه پکیج با آسیب‌پذیری شدید دارد.
- تایپ‌های TypeScript اضافه شده‌اند و تست‌ها بدون اینترنت، با یک سرور شبیه‌سازی‌شده اجرا می‌شوند.

فهرست کامل در [CHANGELOG.md](CHANGELOG.md) آمده است.

## رفع اشکال

**آدرس چاپ می‌شود ولی باز کردنش timeout می‌خورد.** شبکهٔ شما اجازهٔ ثبت تونل را می‌دهد ولی خود اتصال‌های تونل را مسدود می‌کند. از <code dir="ltr">--proxy</code> یا VPN در حالت سراسری استفاده کنید.

**از بازدیدکننده‌ها رمز تونل خواسته می‌شود.** این صفحهٔ ضدفیشینگ loca.lt است؛ بخش [رمز تونل](#رمز-تونل) را ببینید.

**زیردامنهٔ دیگری گرفتم.** کس دیگری همین الان از آن استفاده می‌کند. زیردامنه باید 4 تا 63 حرف کوچک انگلیسی یا عدد باشد.

**خطای «503 - Tunnel Unavailable» یا کندی.** سرور عمومی بین افراد زیادی مشترک است و گاهی شلوغ می‌شود. <code dir="ltr">lt</code> دوباره تلاش می‌کند؛ برای کار جدی، [سرور](https://github.com/localtunnel/server) خودتان را راه بیندازید و آدرسش را به <code dir="ltr">--host</code> بدهید.

**اینسپکتور روی پورت 4040 نیست.** برنامهٔ دیگری، شاید یک <code dir="ltr">lt</code> دیگر، آن پورت را گرفته است؛ <code dir="ltr">lt</code> پورت آزاد بعدی را برمی‌دارد و در خروجی نشان می‌دهد. اینسپکتور فقط روی 127.0.0.1 گوش می‌دهد، پس آن را روی همان کامپیوتر باز کنید.

**امن است؟** هر کسی آدرس را داشته باشد به پورتی که باز کرده‌اید دسترسی دارد؛ پس فقط سرور توسعه را باز کنید و بعد از کار <code dir="ltr">lt</code> را ببندید. اتصال بازدیدکننده‌ها به loca.lt از HTTPS است، ولی اتصال بین سرور تونل و کامپیوتر شما رمزگذاری نشده است.

## توسعه

</div>

```
npm install
npm test            # offline tests against a mock tunnel server and proxies
npm run lint
npm run typecheck
npm run test:live   # end-to-end through loca.lt, needs internet access
```

<div dir="rtl">

برای دیدن جزئیات کار برنامه، <code dir="ltr">DEBUG=localtunnel:&#42;</code> را تنظیم کنید. مشارکت با کمال میل پذیرفته می‌شود؛ [CONTRIBUTING.md](CONTRIBUTING.md) را ببینید.

## مجوز

منتشرشده با مجوز MIT؛ فایل [LICENSE](LICENSE) را ببینید. نسخهٔ اصلی را Roman Shtylman و مشارکت‌کنندگان localtunnel نوشته‌اند.

کدهای QR با [کتابخانهٔ QR Code generator](https://www.nayuki.io/page/qr-code-generator-library) از Project Nayuki (مجوز MIT) ساخته می‌شوند که در پوشهٔ <code dir="ltr">lib/vendor/</code> قرار دارد.

</div>
