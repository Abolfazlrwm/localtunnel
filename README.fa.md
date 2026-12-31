<div dir="rtl">

# localtunnel

[English](README.md) | **فارسی**

localtunnel سروری را که روی کامپیوتر خودتان اجرا می‌کنید (localhost) با یک آدرس عمومی HTTPS در اینترنت در دسترس می‌گذارد؛ بدون تنظیم DNS و بدون دیپلوی. برای تست وب‌هوک‌ها و callbackها (مثل درگاه پرداخت، ربات تلگرام یا Twilio)، نشان دادن کار به دیگران و باز کردن سایت روی موبایل مناسب است.

> این مخزن نسخهٔ به‌روز و نگهداری‌شدهٔ [localtunnel/localtunnel](https://github.com/localtunnel/localtunnel) است که آخرین نسخه‌اش (2.0.2) در سال 2021 منتشر شد. همان API و همان دستور `lt` را دارد و می‌تواند مستقیم جایگزین آن شود.

## شروع سریع

به [Node.js](https://nodejs.org) نسخهٔ 20 یا جدیدتر نیاز دارد.

</div>

```
npx --allow-git=root github:Abolfazlrwm/localtunnel --port 8000
```

<div dir="rtl">

> npm نسخهٔ 12 به بعد، بدون اجازهٔ `allow-git`، پکیج را مستقیم از گیت‌هاب نصب نمی‌کند. گزینهٔ `--allow-git=root` این اجازه را فقط برای همین پکیج می‌دهد و نسخه‌های قدیمی‌تر npm هم آن را می‌پذیرند.

## نصب

### نصب سراسری (دستور `lt`)

</div>

```
npm install -g --allow-git=root github:Abolfazlrwm/localtunnel
```

<div dir="rtl">

### به‌عنوان وابستگی در پروژه

</div>

```
npm install --allow-git=root github:Abolfazlrwm/localtunnel
```

<div dir="rtl">

نام پکیج همان `localtunnel` مانده است، پس کدهایی که `require('localtunnel')` دارند بدون تغییر کار می‌کنند. با npm 12 به بعد، خط `allow-git=root` را هم در فایل `.npmrc` پروژه بگذارید تا `npm install` و `npm ci` بعدی هم بتوانند آن را دریافت کنند.

### از روی سورس

</div>

```
git clone https://github.com/Abolfazlrwm/localtunnel.git
cd localtunnel
npm install
npm link
```

<div dir="rtl">

## استفاده

</div>

```
lt --port 8000
```

<div dir="rtl">

برنامه به سرور تونل وصل می‌شود و آدرس عمومی را چاپ می‌کند. تا وقتی برنامه باز است، آن آدرس کار می‌کند. اگر سرور محلی خود را ری‌استارت کنید، `lt` منتظر می‌ماند و دوباره وصل می‌شود. اگر کامپیوتر به خواب برود یا اینترنت قطع و وصل شود، `lt` بسته نمی‌شود، دوباره تلاش می‌کند و تونل را با همان زیردامنه دوباره ثبت می‌کند. برای بستن تونل `Ctrl+C` را بزنید.

### رمز تونل (Tunnel password)

سرور عمومی `loca.lt` به کسانی که برای اولین بار آدرس را با مرورگر باز می‌کنند صفحه‌ای نشان می‌دهد و «رمز تونل» را می‌پرسد. این رمز همان IP عمومی‌ای است که تونل از آن باز شده و `lt` آن را بلافاصله بعد از آدرس چاپ می‌کند:

</div>

```
your url is: https://wild-cats-sing.loca.lt
tunnel password: 203.0.113.7 (visitors may be asked for it on their first visit)
```

<div dir="rtl">

برنامه‌ها (وب‌هوک‌ها و کلاینت‌های API) با فرستادن هدر `bypass-tunnel-reminder` با هر مقداری، یا یک `User-Agent` غیرمرورگری، این صفحه را نمی‌بینند. با `--no-print-password` رمز چاپ نمی‌شود.

### استفاده با پروکسی (مثلاً v2rayN)

در بعضی شبکه‌ها، از جمله اینترنت ایران، اتصال به پورت‌های تونل سرور loca.lt فیلتر می‌شود. در این حالت `lt` آدرس را چاپ می‌کند، ولی باز کردن آن به timeout می‌خورد. راه حل این است که تونل از پروکسی عبور کند. اگر v2rayN، Clash یا برنامهٔ مشابهی دارید، آن را روشن کنید و آدرس پروکسی محلی‌اش را بدهید:

</div>

```
lt --port 8000 --proxy socks5://127.0.0.1:10808
```

<div dir="rtl">

پورت پیش‌فرض SOCKS در v2rayN عدد 10808 است. ثبت تونل و همهٔ اتصال‌ها از پروکسی عبور می‌کنند و رمز تونل هم IP سرور پروکسی خواهد بود. پروکسی HTTP (`http://127.0.0.1:10809`) و پروکسی با نام کاربری (`socks5://user:pass@host:port`) هم پشتیبانی می‌شوند. اگر VPN شما در حالت TUN (سراسری) است، به `--proxy` نیازی ندارید.

### گزینه‌ها

| گزینه | توضیح |
| --- | --- |
| `-p`, `--port` | پورت سرور محلی (اجباری؛ اگر داده نشود متغیر `PORT` خوانده می‌شود) |
| `-h`, `--host` | سرور تونل (پیش‌فرض `https://loca.lt`) |
| `-s`, `--subdomain` | درخواست یک زیردامنهٔ مشخص (حروف کوچک انگلیسی و عدد، 4 تا 63 کاراکتر) |
| `-l`, `--local-host` | وصل شدن به این hostname به‌جای `localhost`؛ هدر `Host` همهٔ درخواست‌ها هم به آن تغییر می‌کند |
| `--local-https` | سرور محلی HTTPS است |
| `--local-cert`, `--local-key`, `--local-ca` | فایل‌های گواهی برای سرور محلی HTTPS |
| `--allow-invalid-cert` | گواهی سرور محلی HTTPS بررسی نشود |
| `--proxy` | عبور از پروکسی SOCKS5 یا HTTP، مثلاً `socks5://127.0.0.1:10808` |
| `-o`, `--open` | باز کردن آدرس تونل در مرورگر |
| `--print-requests` | چاپ هر درخواست ورودی |
| `--no-print-password` | رمز تونل چاپ نشود |
| `--help`, `--version` | راهنما و شمارهٔ نسخه |

### متغیرهای محیطی

همهٔ گزینه‌ها را می‌توان با پیشوند `LT_` از متغیر محیطی هم داد. برای نمونه در PowerShell:

</div>

```powershell
$env:LT_PROXY = "socks5://127.0.0.1:10808"
$env:LT_SUBDOMAIN = "myapp"
lt --port 3000
```

<div dir="rtl">

متغیرهای بدون پیشوند مثل `HOST` نادیده گرفته می‌شوند؛ فقط `PORT` برای سازگاری با نسخهٔ قبل خوانده می‌شود.

## استفاده در کد (API)

</div>

```js
const localtunnel = require('localtunnel');

(async () => {
  const tunnel = await localtunnel({ port: 3000, subdomain: 'myapp' });
  console.log(tunnel.url); // https://myapp.loca.lt

  tunnel.on('request', info => console.log(info.method, info.path));
  tunnel.on('error', err => console.error(err.message));
  // tunnel.close();
})();
```

<div dir="rtl">

فهرست کامل گزینه‌ها و رویدادها در [README انگلیسی](README.md#api) آمده است.

## تفاوت با نسخهٔ اصلی

- **سرور پیش‌فرض `https://loca.lt`**: دامنهٔ قدیمی `localtunnel.me` در بعضی شبکه‌ها در دسترس نیست.
- **پشتیبانی از پروکسی**: با `--proxy` می‌توان از v2rayN و برنامه‌های مشابه استفاده کرد.
- **پیام خطای روشن**: زیردامنهٔ نامعتبر بلافاصله خطا می‌دهد، به‌جای اینکه برنامه بی‌صدا تا ابد تلاش کند. اگر سرور در دسترس نباشد، `lt` این را اعلام می‌کند و با فاصلهٔ فزاینده دوباره تلاش می‌کند.
- **بازیابی خودکار**: بعد از خواب کامپیوتر یا قطعی اینترنت، تونل دوباره ثبت می‌شود و برنامه با خطای «connection refused» بسته نمی‌شود.
- **رفع باگ `--local-host`**: هدر `Host` در همهٔ درخواست‌های یک اتصال keep-alive عوض می‌شود، نه فقط اولی، و بدنهٔ باینری درخواست‌ها خراب نمی‌شود.
- **رفع باگ `--local-https`**: بدون `--local-cert` کرش نمی‌کند و خطای گواهی را با راهنما گزارش می‌دهد.
- **CLI بهتر**: نمایش رمز تونل، هشدار وقتی زیردامنهٔ درخواستی گرفته شده، بستن تمیز با `Ctrl+C` و پیام خطا بدون stack trace.
- **نگهداری**: وابستگی‌های قدیمی و آسیب‌پذیر (axios 0.21 و openurl) حذف شدند، تست‌ها بدون اینترنت با یک سرور شبیه‌سازی‌شده اجرا می‌شوند و GitHub Actions جای Travis CI را گرفته است.

جزئیات در [CHANGELOG.md](CHANGELOG.md).

## توسعه

</div>

```
npm install
npm test           # تست‌های آفلاین
npm run lint
npm run test:live  # تست واقعی از طریق loca.lt
```

<div dir="rtl">

برای دیدن جزئیات کار برنامه، متغیر `DEBUG=localtunnel:*` را تنظیم کنید.

## مجوز

MIT. نسخهٔ اصلی را Roman Shtylman و مشارکت‌کنندگان localtunnel نوشته‌اند؛ [LICENSE](LICENSE) را ببینید.

</div>
