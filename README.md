# EV Cost

A small offline-capable PWA for working out the running costs and efficiency of an electric car.

- **Costs**: cost per mile/km, per full charge, per year and per month, from battery size, efficiency, charging losses and a home/public electricity price mix. It also compares the EV with a petrol or diesel car and shows the electricity price at which the two cost the same.
- **Trip**: energy, cost, battery % and charge stops for a journey.
- **Charge**: energy, cost, time and range added for one charging session.

Supports miles/km, six efficiency units (mi/kWh, km/kWh, kWh/100km, kWh/100mi, Wh/mi, Wh/km), UK/US mpg or L/100km, and £/€/$. Settings are saved in `localStorage` on the device.

It has no dependencies and no build step: plain HTML, CSS and ES modules.

## Run locally

```sh
npm start        # http://localhost:8080 (PORT=… to change)
npm test         # unit tests for calc.js (node:test)
npm run icons    # regenerate PNG icons from icons/icon.svg (needs Playwright)
```

## Deploy

Serve the folder from any static host over HTTPS (GitHub Pages, Netlify, Cloudflare Pages, …). After changing any cached file, bump `VERSION` in `sw.js` so installed copies pick up the update.
