<p align="center">
  <img src=".github/logo.svg" width="88" alt="">
</p>

<h1 align="center">localtunnel</h1>

<p align="center" dir="rtl">
  سرور لوکال خود را برای تست و اشتراک‌گذاری در اینترنت در دسترس بگذارید.
</p>

<p align="center">
  <a href="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml"><img src="https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Abolfazlrwm/localtunnel/releases"><img src="https://img.shields.io/github/v/release/Abolfazlrwm/localtunnel" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Abolfazlrwm/localtunnel" alt="MIT license"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · فارسی
</p>

<div dir="rtl">

localtunnel به وب‌سروری که روی کامپیوتر شما اجرا می‌شود یک آدرس عمومی HTTPS می‌دهد. دیگران می‌توانند تغییرات شما را ببینند و سرویس‌هایی مثل درگاه پرداخت، GitHub یا ربات تلگرام به وب‌هوک شما می‌رسند؛ بدون اینکه به DNS دست بزنید یا چیزی را دیپلوی کنید.

این مخزن نسخهٔ نگهداری‌شدهٔ [localtunnel/localtunnel](https://github.com/localtunnel/localtunnel) است که آخرین نسخه‌اش (2.0.2) مال سال 2021 است. همان API و همان دستور <code dir="ltr">lt</code> را دارد و مستقیم جایگزین آن می‌شود. علاوه بر این از پروکسی SOCKS5 و HTTP پشتیبانی می‌کند، بعد از قطع شدن اینترنت خودش دوباره وصل می‌شود و چند باگ قدیمی را هم رفع کرده است؛ بخش [تفاوت با نسخهٔ اصلی](#تفاوت-با-نسخهٔ-اصلی) را ببینید.

## شروع سریع

به Node.js نسخهٔ 20 یا جدیدتر نیاز دارید.

</div>

```
$ npx --allow-git=root github:Abolfazlrwm/localtunnel --port 3000
your url is: https://wise-dolphins-sing-4f2a.loca.lt
tunnel password: 203.0.113.7 (visitors may be asked for it on their first visit)
```

<div dir="rtl">

از این لحظه هر کسی این آدرس را داشته باشد به سرور روی پورت 3000 شما دسترسی دارد، تا وقتی <code dir="ltr">lt</code> را با Ctrl+C متوقف کنید.

npm نسخهٔ 12 به بعد فقط وقتی پکیج را از مخزن git نصب می‌کند که تنظیم <code dir="ltr">allow-git</code> اجازه بدهد. گزینهٔ <code dir="ltr">--allow-git=root</code> این اجازه را فقط برای همین پکیج می‌دهد و نسخه‌های قدیمی‌تر npm هم آن را می‌پذیرند.

## نصب

نصب سراسری، برای دستور <code dir="ltr">lt</code>:

</div>

```
npm install -g --allow-git=root github:Abolfazlrwm/localtunnel
```

<div dir="rtl">

به‌عنوان وابستگی پروژه. نام پکیج همان <code dir="ltr">localtunnel</code> است، پس <code dir="ltr">require('localtunnel')</code> بدون تغییر کار می‌کند:

</div>

```
npm install --allow-git=root github:Abolfazlrwm/localtunnel
```

<div dir="rtl">

با npm 12 به بعد، خط <code dir="ltr">allow-git=root</code> را هم به فایل <code dir="ltr">.npmrc</code> پروژه اضافه کنید؛ وگرنه <code dir="ltr">npm install</code> و <code dir="ltr">npm ci</code> بعدی از دریافت آن خودداری می‌کنند.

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
| <code dir="ltr">-p</code>, <code dir="ltr">--port</code> | پورت محلی (اجباری؛ اگر داده نشود متغیر <code dir="ltr">PORT</code> خوانده می‌شود) |
| <code dir="ltr">-s</code>, <code dir="ltr">--subdomain</code> | درخواست این زیردامنه (پیش‌فرض: یک نام تصادفی) |
| <code dir="ltr">-h</code>, <code dir="ltr">--host</code> | سرور تونل (پیش‌فرض: <code dir="ltr">https://loca.lt</code>) |
| <code dir="ltr">--proxy</code> | اتصال به سرور از طریق پروکسی SOCKS5 یا HTTP، مثلاً <code dir="ltr">socks5://127.0.0.1:10808</code> |
| <code dir="ltr">-l</code>, <code dir="ltr">--local-host</code> | وصل شدن به این hostname به‌جای localhost؛ هدر <code dir="ltr">Host</code> همهٔ درخواست‌ها هم به آن تغییر می‌کند |
| <code dir="ltr">--local-https</code> | سرور محلی HTTPS است |
| <code dir="ltr">--local-cert</code> | فایل گواهی (PEM) سرور محلی HTTPS |
| <code dir="ltr">--local-key</code> | فایل کلید گواهی سرور محلی HTTPS |
| <code dir="ltr">--local-ca</code> | فایل CA برای گواهی‌های self-signed |
| <code dir="ltr">--allow-invalid-cert</code> | گواهی سرور محلی HTTPS بررسی نشود |
| <code dir="ltr">-o</code>, <code dir="ltr">--open</code> | باز کردن آدرس تونل در مرورگر |
| <code dir="ltr">--print-requests</code> | چاپ اطلاعات هر درخواست |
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

## استفاده در کد

</div>

```js
const localtunnel = require('localtunnel');

(async () => {
  const tunnel = await localtunnel({ port: 3000, subdomain: 'myapp' });
  console.log(tunnel.url); // https://myapp.loca.lt

  tunnel.on('request', info => console.log(info.method, info.path));
  tunnel.on('close', () => console.log('tunnel closed'));
})();
```

<div dir="rtl">

تایپ‌های TypeScript همراه پکیج هستند. فهرست کامل گزینه‌ها و رویدادها در [README انگلیسی](README.md#api) آمده است.

## تفاوت با نسخهٔ اصلی

- سرور پیش‌فرض <code dir="ltr">https://loca.lt</code> است. سرور پیش‌فرض قبلی، <code dir="ltr">localtunnel.me</code>، از بعضی شبکه‌ها در دسترس نیست و برنامه در این حالت بدون هیچ پیامی گیر می‌کرد.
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

</div>
