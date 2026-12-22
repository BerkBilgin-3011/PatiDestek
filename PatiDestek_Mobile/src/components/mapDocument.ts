/** Telefondaki harita: WebView içinde Leaflet. Google Haritalar anahtarı gerektirmez. */
export const MAP_BASE_URL = "https://localhost/";

export const MAP_HTML = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<style>html,body,#map{height:100%;margin:0;background:#2A3530}#error{display:none;padding:24px;font:15px sans-serif;color:#EBA99E}</style>
</head>
<body>
<div id="map"></div>
<div id="error">Harita yüklenemedi. İnternet bağlantını kontrol et.</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<script>
(function () {
  function post(message) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }
  if (!window.L) {
    document.getElementById("map").style.display = "none";
    document.getElementById("error").style.display = "block";
    return;
  }
  var map = L.map("map").setView([39, 35], 6);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);
  var layer = L.layerGroup().addTo(map);
  var last = { key: "", user: "", selected: null };
  function dot(color, size, icon) {
    return L.divIcon({
      className: "",
      html: '<div style="box-sizing:border-box;width:' + size + "px;height:" + size + "px;border-radius:50%;background:" + color + ';border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font-size:' + size * 0.5 + 'px;line-height:1">' + (icon || "") + "</div>",
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2]
    });
  }
  map.on("click", function (e) {
    post({ type: "pick", latitude: e.latlng.lat, longitude: e.latlng.lng });
  });
  window.updateMap = function (state) {
    layer.clearLayers();
    state.markers.forEach(function (m) {
      L.marker([m.latitude, m.longitude], { icon: dot(m.color, (m.icon ? 36 : 30) + (m.id === state.selectedId ? 8 : 0), m.icon) })
        .on("click", function () { post({ type: "select", id: m.id }); })
        .addTo(layer);
    });
    if (state.userLocation) L.marker([state.userLocation.latitude, state.userLocation.longitude], { icon: dot("#2583EB", 18), interactive: false }).addTo(layer);
    if (state.picked) L.marker([state.picked.latitude, state.picked.longitude], { icon: dot("#B3261E", 30), interactive: false }).addTo(layer);
    var key = state.markers.map(function (m) { return m.id; }).join();
    if (key !== last.key && state.markers.length) {
      map.fitBounds(state.markers.map(function (m) { return [m.latitude, m.longitude]; }), { padding: [40, 40], maxZoom: 15 });
    }
    var user = JSON.stringify(state.userLocation || null);
    if (user !== last.user && state.userLocation) map.setView([state.userLocation.latitude, state.userLocation.longitude], 14);
    if (state.selectedId !== last.selected) {
      state.markers.forEach(function (m) {
        if (m.id === state.selectedId) map.setView([m.latitude, m.longitude], Math.max(map.getZoom(), 15));
      });
    }
    last = { key: key, user: user, selected: state.selectedId };
  };
  post({ type: "ready" });
})();
</script>
</body>
</html>`;
