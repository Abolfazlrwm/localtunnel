<div align="center">

<img src=".github/assets/banner.svg" alt="localtunnel: سرور محلی را با یک دستور در اینترنت در دسترس بگذارید" width="100%">

<br>

[![CI](https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml/badge.svg)](https://github.com/Abolfazlrwm/localtunnel/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Abolfazlrwm/localtunnel?color=22d3ee&label=release)](https://github.com/Abolfazlrwm/localtunnel/releases)
[![Node.js](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Types included](https://img.shields.io/badge/types-included-3178c6?logo=typescript&logoColor=white)](localtunnel.d.ts)
[![License: MIT](https://img.shields.io/badge/license-MIT-a78bfa)](LICENSE)

</div>

<div align="center" dir="rtl">

### سرور لوکال خود را با یک دستور در اینترنت در دسترس بگذارید.

بدون ثبت‌نام، بدون تنظیمات و رایگان. نسخهٔ به‌روز و نگهداری‌شدهٔ [localtunnel](https://github.com/localtunnel/localtunnel)<br>
با **پشتیبانی از پروکسی (مناسب v2rayN)**، **اتصال مجدد خودکار**، پیام‌های خطای روشن و CLI بهتر.

[**شروع سریع**](#-شروع-سریع) ·
[چرا این نسخه؟](#-چرا-این-نسخه) ·
[استفاده](#-استفاده) ·
[استفاده با پروکسی](#-استفاده-با-پروکسی-ویژهٔ-ایران) ·
[پرسش‌های رایج](#-پرسشهای-رایج) ·
[English](README.md)

</div>

<div dir="rtl">

## 🚀 شروع سریع

به [Node.js](https://nodejs.org) نسخهٔ 20 یا جدیدتر نیاز دارد.

</div>

```bash
npx --allow-git=root github:Abolfazlrwm/localtunnel --port 3000
```

<p align="center">
  <img src=".github/assets/demo.svg" alt="lt آدرس عمومی https و رمز تونل را چاپ می‌کند" width="820">
</p>

<div dir="rtl">

آدرس <code dir="ltr">https://….loca.lt</code> را که چاپ می‌شود برای هر کسی بفرستید؛ تا وقتی <kbd>Ctrl</kbd>+<kbd>C</kbd> را نزده‌اید، برنامه‌ای که روی پورت 3000 اجرا می‌کنید از اینترنت در دسترس است.

> 📌 npm نسخهٔ 12 به بعد فقط وقتی پکیج را مستقیم از گیت‌هاب نصب می‌کند که <code dir="ltr">allow-git</code> اجازه بدهد. گزینهٔ <code dir="ltr">--allow-git=root</code> این اجازه را فقط برای همین پکیج می‌دهد و نسخه‌های قدیمی‌تر npm هم آن را می‌پذیرند.

## ✨ چرا این نسخه؟

نسخهٔ اصلی از سال 2021 به‌روز نشده است. این نسخه همان API و همان دستور <code dir="ltr">lt</code> را نگه داشته و مشکلات امروزی‌اش را حل کرده است:

| | localtunnel 2.0.2 | **این نسخه** |
| --- | --- | --- |
| سرور پیش‌فرض | <code dir="ltr">localtunnel.me</code> که در بعضی شبکه‌ها (از جمله ایران) باز نمی‌شود | <code dir="ltr">loca.lt</code> |
| پروکسی SOCKS5 / HTTP | ❌ | ✅ <code dir="ltr">--proxy</code> |
| بعد از خواب کامپیوتر یا قطعی اینترنت | با خطای *connection refused* بسته می‌شود | دوباره وصل می‌شود و زیردامنه را حفظ می‌کند |
| زیردامنهٔ نامعتبر | بی‌صدا تا ابد تلاش می‌کند | فوراً خطای روشن می‌دهد |
| در دسترس نبودن سرور | بدون هیچ پیامی گیر می‌کند | اعلام می‌کند و با فاصلهٔ فزاینده دوباره تلاش می‌کند |
| <code dir="ltr">--local-host</code> در اتصال‌های keep-alive | فقط درخواست اول | همهٔ درخواست‌ها |
| <code dir="ltr">--local-https</code> بدون فایل گواهی | کرش می‌کند | کار می‌کند |
| رمز تونل loca.lt | باید خودتان پیدا کنید | چاپ می‌شود |
| متغیر <code dir="ltr">HOST=0.0.0.0</code> در سیستم | آدرس سرور را خراب می‌کند | نادیده گرفته می‌شود |
| <code dir="ltr">npm audit</code> | 3 پکیج با آسیب‌پذیری شدید (axios، follow-redirects، ansi-regex) | بدون آسیب‌پذیری |
| وابستگی‌های زمان اجرا | 4 | 2 |
| تایپ‌های TypeScript | پکیج جداگانهٔ <code dir="ltr">@types</code> | همراه پکیج |
| تست‌ها | به سرور عمومی وابسته بودند | تست آفلاین، CI روی Linux و Windows با Node.js 20 تا 26 |

## 📦 نصب

**نصب سراسری** (برای دستور <code dir="ltr">lt</code>):

</div>

```bash
npm install -g --allow-git=root github:Abolfazlrwm/localtunnel
```

<div dir="rtl">

**به‌عنوان وابستگی در پروژه.** نام پکیج همان <code dir="ltr">localtunnel</code> است، پس <code dir="ltr">require('localtunnel')</code> بدون تغییر کار می‌کند:

</div>

```bash
npm install --allow-git=root github:Abolfazlrwm/localtunnel
```

<div dir="rtl">

با npm 12 به بعد، خط <code dir="ltr">allow-git=root</code> را هم در فایل <code dir="ltr">.npmrc</code> پروژه بگذارید تا <code dir="ltr">npm install</code> و <code dir="ltr">npm ci</code> بعدی هم بتوانند آن را دریافت کنند.

**از روی سورس:**

</div>

```bash
git clone https://github.com/Abolfazlrwm/localtunnel.git
cd localtunnel
npm install
npm link
```

<div dir="rtl">

## 🛠 استفاده

</div>

```bash
# در دسترس گذاشتن پورت 3000
lt --port 3000

# درخواست زیردامنهٔ ثابت: https://myapp.loca.lt
lt --port 3000 --subdomain myapp

# عبور از پروکسی محلی SOCKS5 (مثل v2rayN یا Clash)
lt --port 3000 --proxy socks5://127.0.0.1:10808

# سرورهای توسعه‌ای که هدر Host را بررسی می‌کنند (Vite، webpack، Django، Rails و ...)
lt --port 5173 --local-host localhost

# سرور محلی HTTPS با گواهی self-signed
lt --port 8443 --local-https --allow-invalid-cert

# باز کردن آدرس در مرورگر و نمایش هر درخواست
lt --port 3000 --open --print-requests
```

<div dir="rtl">

<code dir="ltr">lt</code> در برابر ری‌استارت سرور محلی و قطع و وصل شدن اینترنت مقاوم است: منتظر برگشتن سرور شما می‌ماند، با فاصلهٔ فزاینده دوباره به سرور تونل وصل می‌شود و اگر سرور تونل را حذف کرده باشد، آن را با همان زیردامنه دوباره ثبت می‌کند.

### 🔑 رمز تونل (Tunnel password)

سرور عمومی loca.lt به کسانی که آدرس شما را با مرورگر باز می‌کنند، یک بار صفحه‌ای نشان می‌دهد و «رمز تونل» را می‌پرسد. این رمز همان IP عمومی‌ای است که تونل از آن باز شده و <code dir="ltr">lt</code> آن را بلافاصله بعد از آدرس چاپ می‌کند (تصویر بالا را ببینید) تا بتوانید به بازدیدکننده‌ها بدهید.

وب‌هوک‌ها و برنامه‌ها اگر هدر <code dir="ltr">bypass-tunnel-reminder</code> (با هر مقداری) یا یک <code dir="ltr">User-Agent</code> غیرمرورگری بفرستند، این صفحه را نمی‌بینند. با <code dir="ltr">--no-print-password</code> رمز چاپ نمی‌شود.

### 🌐 استفاده با پروکسی (ویژهٔ ایران)

در بعضی شبکه‌ها، از جمله اینترنت ایران، اتصال به پورت‌های تونل سرور loca.lt فیلتر است. در این حالت <code dir="ltr">lt</code> آدرس را چاپ می‌کند ولی باز کردنش به timeout می‌خورد. راه حل این است که تونل از پروکسی عبور کند. v2rayN، Clash یا برنامهٔ مشابه را روشن کنید و آدرس پروکسی محلی‌اش را بدهید:

</div>

```bash
lt --port 3000 --proxy socks5://127.0.0.1:10808
```

<div dir="rtl">

پورت پیش‌فرض SOCKS در v2rayN عدد 10808 است. ثبت تونل و همهٔ اتصال‌ها از پروکسی عبور می‌کنند و رمز تونل هم IP سرور پروکسی خواهد بود. پروکسی HTTP (<code dir="ltr">http://127.0.0.1:10809</code>) و پروکسی با نام کاربری (<code dir="ltr">socks5://user:pass@host:port</code>) هم پشتیبانی می‌شوند. اگر VPN شما در حالت TUN (سراسری) است، به <code dir="ltr">--proxy</code> نیازی ندارید.

### ⚙️ گزینه‌ها

| گزینه | توضیح |
| --- | --- |
| <code dir="ltr">-p</code>, <code dir="ltr">--port</code> | پورت سرور محلی (اجباری؛ اگر داده نشود متغیر <code dir="ltr">PORT</code> خوانده می‌شود) |
| <code dir="ltr">-s</code>, <code dir="ltr">--subdomain</code> | درخواست یک زیردامنهٔ مشخص (حروف کوچک انگلیسی و عدد، 4 تا 63 کاراکتر) |
| <code dir="ltr">-h</code>, <code dir="ltr">--host</code> | سرور تونل (پیش‌فرض <code dir="ltr">https://loca.lt</code>) |
| <code dir="ltr">--proxy</code> | عبور از پروکسی SOCKS5 یا HTTP، مثلاً <code dir="ltr">socks5://127.0.0.1:10808</code> |
| <code dir="ltr">-l</code>, <code dir="ltr">--local-host</code> | وصل شدن به این hostname به‌جای <code dir="ltr">localhost</code>؛ هدر <code dir="ltr">Host</code> همهٔ درخواست‌ها هم به آن تغییر می‌کند |
| <code dir="ltr">--local-https</code> | سرور محلی HTTPS است |
| <code dir="ltr">--local-cert</code> | فایل گواهی (PEM) سرور محلی HTTPS |
| <code dir="ltr">--local-key</code> | فایل کلید گواهی سرور محلی HTTPS |
| <code dir="ltr">--local-ca</code> | فایل CA برای گواهی‌های self-signed |
| <code dir="ltr">--allow-invalid-cert</code> | گواهی سرور محلی HTTPS بررسی نشود |
| <code dir="ltr">-o</code>, <code dir="ltr">--open</code> | باز کردن آدرس تونل در مرورگر |
| <code dir="ltr">--print-requests</code> | نمایش هر درخواست ورودی |
| <code dir="ltr">--no-print-password</code> | رمز تونل چاپ نشود |
| <code dir="ltr">--help</code>, <code dir="ltr">--version</code> | راهنما و شمارهٔ نسخه |

### متغیرهای محیطی

همهٔ گزینه‌ها را می‌توان با پیشوند <code dir="ltr">LT&#95;</code> از متغیر محیطی هم داد. برای نمونه در PowerShell:

</div>

```powershell
$env:LT_PROXY = "socks5://127.0.0.1:10808"
$env:LT_SUBDOMAIN = "myapp"
lt --port 3000
```

<div dir="rtl">

متغیرهای بدون پیشوند مثل <code dir="ltr">HOST</code> نادیده گرفته می‌شوند؛ فقط <code dir="ltr">PORT</code> برای سازگاری با نسخهٔ قبل خوانده می‌شود.

## 🧩 استفاده در کد (API)

</div>

```js
const localtunnel = require('localtunnel');

(async () => {
  const tunnel = await localtunnel({ port: 3000, subdomain: 'myapp' });
  console.log(tunnel.url); // https://myapp.loca.lt

  tunnel.on('request', ({ method, path }) => console.log(method, path));
  tunnel.on('error', err => console.error(err.message));

  // بعداً: tunnel.close();
})();
```

<div dir="rtl">

تایپ‌های TypeScript همراه پکیج هستند. فهرست کامل گزینه‌ها، رویدادها و متدها در [README انگلیسی](README.md#-api) آمده است.

## 💡 کاربردها

- **وب‌هوک روی لپ‌تاپ:** درگاه پرداخت، ربات تلگرام، GitHub و هر سرویسی که آدرس callback عمومی می‌خواهد.
- **تست روی گوشی و تبلت:** باز کردن سرور توسعه روی دستگاه واقعی، بدون تنظیم شبکه.
- **نشان دادن کار:** فرستادن لینک برای مشتری یا هم‌تیمی، بدون دیپلوی.
- **تست خودکار:** باز کردن تونل از داخل اسکریپت یا تست‌ها با API.

## ❓ پرسش‌های رایج

<details>
<summary><b>آدرس چاپ می‌شود ولی باز کردنش timeout می‌خورد.</b></summary>
<br>

شبکهٔ شما اجازهٔ ثبت تونل را می‌دهد ولی اتصال‌های خود تونل را مسدود می‌کند. از <code dir="ltr">--proxy</code> استفاده کنید ([استفاده با پروکسی](#-استفاده-با-پروکسی-ویژهٔ-ایران)) یا VPN را در حالت سراسری (TUN) روشن کنید.

</details>

<details>
<summary><b>بازدیدکننده‌ها صفحه‌ای می‌بینند که «tunnel password» می‌خواهد.</b></summary>
<br>

این صفحهٔ هشدار ضدفیشینگ loca.lt است. رمزی را که <code dir="ltr">lt</code> چاپ کرده به آن‌ها بدهید، یا در برنامه‌ها هدر <code dir="ltr">bypass-tunnel-reminder</code> را بفرستید. بخش [رمز تونل](#-رمز-تونل-tunnel-password) را ببینید.

</details>

<details>
<summary><b>زیردامنه‌ای خواستم ولی زیردامنهٔ دیگری گرفتم.</b></summary>
<br>

کس دیگری همین الان از آن استفاده می‌کند و <code dir="ltr">lt</code> این را اعلام می‌کند. زیردامنه باید 4 تا 63 حرف کوچک انگلیسی یا عدد باشد.

</details>

<details>
<summary><b>خطای «503 - Tunnel Unavailable» می‌گیرم یا تونل کند است.</b></summary>
<br>

سرور عمومی بین افراد زیادی مشترک است و گاهی شلوغ می‌شود. <code dir="ltr">lt</code> دوباره تلاش می‌کند؛ برای کار جدی، سرور خودتان را راه بیندازید.

</details>

<details>
<summary><b>می‌توانم سرور خودم را داشته باشم؟</b></summary>
<br>

بله. [localtunnel/server](https://github.com/localtunnel/server) را روی سروری با IP عمومی و دامنهٔ wildcard اجرا کنید و بعد <code dir="ltr">lt --port 3000 --host https://tunnel.example.com</code> بزنید.

</details>

<details>
<summary><b>امن است؟</b></summary>
<br>

هر کسی آدرس را داشته باشد به پورتی که باز کرده‌اید دسترسی دارد؛ پس فقط سرور توسعه را باز کنید و بعد از کار تونل را ببندید. اتصال بازدیدکننده‌ها به loca.lt از HTTPS است، ولی اتصال بین سرور تونل و کامپیوتر شما رمزگذاری نشده است. سرور عمومی را پروژهٔ localtunnel اداره می‌کند، نه این مخزن.

</details>

## 🤝 مشارکت

گزارش باگ، ایده و Pull Request با کمال میل پذیرفته می‌شود! از [CONTRIBUTING.md](CONTRIBUTING.md) شروع کنید؛ <code dir="ltr">npm test</code> همهٔ تست‌ها را بدون اینترنت در چند ثانیه اجرا می‌کند. لطفاً [آیین‌نامهٔ رفتاری](CODE_OF_CONDUCT.md) را رعایت کنید و مشکلات امنیتی را طبق [SECURITY.md](SECURITY.md) به‌صورت خصوصی گزارش دهید.

## 📄 مجوز

منتشرشده با مجوز [MIT](LICENSE)، بر پایهٔ [localtunnel](https://github.com/localtunnel/localtunnel) نوشتهٔ Roman Shtylman و مشارکت‌کنندگان.

</div>

<div align="center" dir="rtl">
<br>

**اگر <code dir="ltr">lt</code> به کارتان آمد، با یک ⭐ به دیده شدنش کمک کنید.**

</div>
