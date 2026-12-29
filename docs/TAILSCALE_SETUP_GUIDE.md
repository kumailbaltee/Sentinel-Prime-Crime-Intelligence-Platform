# Remote Setup Guide (Tailscale)

Agar aap apne ghar wale PC par project chala kar usay University mein apne laptop par dikhana chahte hain (Live over the internet), tou iska sab se asan aur secure tareeqa **Tailscale** hai. Yeh aapke PC aur Laptop ke darmiyan aik private internet connection bana deta hai.

## Step 1: Tailscale Install Karein (PC & Laptop)
1. Apne **PC** aur **Laptop** dono par [Tailscale ki website](https://tailscale.com/download) par jayen.
2. Dono par software download aur install karein.
3. Dono par same Gmail/Microsoft account se **Log in** karein.

## Step 2: PC ka IP Address Note Karein
Jab aap PC par Tailscale mein login kar lein ge, tou Taskbar (niche right side jahan time hota hai) mein Tailscale ke icon par click karein.
Wahan aapke PC ka naam aur uske sath aik IP address likha hoga (misal ke taur par: `100.101.102.103`). 
Us IP address ko copy kar lein.

## Step 3: PC mein Code ki Tabdeeli
Ab aapne apne **PC** (jis par project chal raha hai) mein files update karni hain taake wo naye IP ko accept kare:

1. **Frontend File:** 
   `E:\Module\sentinel-prime\frontend\.env` ko kisi editor mein open karein.
   Is line ko change karein:
   `REACT_APP_API_URL=http://localhost:5000/api`
   Ko is tarah kar dein (Apna Tailscale wala IP likhein):
   `REACT_APP_API_URL=http://100.101.102.103:5000/api`

2. **START.bat File:**
   `E:\Module\sentinel-prime\START.bat` par right-click kar ke "Edit" karein.
   Line number 87 ke qareeb yeh likha hoga:
   `echo FRONTEND_URL=http://localhost:3000`
   Usay change kar ke yeh likh dein:
   `echo FRONTEND_URL=http://100.101.102.103:3000`
   Aur file ko save (Ctrl+S) kar dein.

## Step 4: PC par Project Start Karein
Apne PC par purane chalte hue cmd/terminals band kar dein.
Ab `START.bat` ko dobara double-click kar ke chalayen aur wait karein jab tak frontend aur backend properly start na ho jayen.
*(Note: Aapka PC defense ke doran ghar par on rehna chahiye aur internet se connect hona chahiye).*

## Step 5: Laptop par Project Open Karein!
Kal university mein jab aap apna defense de rahe hon, tou apne laptop par browser open karein (laptop university ke internet se connect ho).
Address bar mein aapne bas yeh URL type karna hai:
`http://100.101.102.103:3000`
*(Yahan apna Tailscale IP likhein jo aapne Step 2 mein note kiya tha)*

Aapka project bilkul wese chalega jaise aap apne PC par baithe hon! 
Aur ab aapke tamam purane accounts (jaise `aap.apni.email@gmail.com`) bilkul theek login honge kyunke sab kuch directly aapke PC se chal raha hai.
