# WebAR Project with MindAR & Three.js

A modern WebAR starter template built with **Vite**, **Three.js**, and **MindAR**.

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Development Server
```bash
npm run dev
```

> **Note on Mobile Testing & Camera Access:**
> Mobile browsers require **HTTPS** or `localhost` to allow camera permissions (`getUserMedia`).
> This project is preconfigured with `@vitejs/plugin-basic-ssl` and `server.host: true` in [vite.config.js](file:///home/semilore/WEB%20AR/vite.config.js), generating a local self-signed certificate so you can test on mobile devices across the same Wi-Fi network.

### 3. Build for Production
```bash
npm run build
```

---

## 📁 Project Structure

```
WEB AR/
├── index.html         # HTML entry point with camera viewport container and overlay
├── main.js            # Three.js scene, lights, cube mesh, and MindAR controller logic
├── style.css          # Full-screen responsive WebAR styling & UI controls
├── vite.config.js     # Vite configuration with HTTPS and LAN host support
├── package.json       # Dependencies (three, mind-ar, vite, @vitejs/plugin-basic-ssl)
└── README.md          # Setup and usage guide
```

---

## 🎯 Marker & Target Creation

MindAR tracks images compiled into binary `.mind` files:

1. Prepare your target image (PNG or JPG with high contrast and feature points).
2. Compile it using the official [MindAR Image Target Compiler](https://hiukim.github.io/mind-ar-js-doc/tools/compile).
3. Place the exported `.mind` file in your `public/` directory (e.g., `public/targets.mind`).
4. Update `imageTargetSrc` in [main.js](file:///home/semilore/WEB%20AR/main.js):
   ```javascript
   const mindarThree = new MindARThree({
     container: container,
     imageTargetSrc: './targets.mind',
   });
   ```

---

## 👤 Face Tracking Alternative

If you want to build Face AR (filters, glasses, masks) instead of Image Tracking:
```javascript
import { MindARThree } from 'mind-ar/dist/mindar-face-three.prod.js';

const mindarThree = new MindARThree({
  container: container,
});
const anchor = mindarThree.addAnchor(168); // Nose bridge landmark
```
