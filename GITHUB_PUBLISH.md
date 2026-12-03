# GitHub Pages-এ পাবলিশ করার ধাপ

1. `.gitignore`-এ `.env` আছে কিনা দেখুন (থাকতে হবে)। `.env` কখনও পুশ করবেন না।
2. `npm run build` চালিয়ে দেখুন কোনো Error নেই।
3. GitHub-এ নতুন রিপোজিটরি খুলুন, তারপর:
   git init
   git add .
   git commit -m "Hisab Khata first release"
   git branch -M main
   git remote add origin https://github.com/YOUR_NAME/hisab-khata.git
   git push -u origin main
4. GitHub রিপোজিটরিতে Settings > Pages > Source: "GitHub Actions" নির্বাচন করুন।
5. Actions ট্যাবে "Deploy to GitHub Pages" সবুজ হলে লিংক পাবেন:
   https://YOUR_NAME.github.io/hisab-khata/