
(function() {
var docEl = document.documentElement;
var revealed = false;
function detectInitialDark() {
try {
if (window.parent && window.parent !== window) {
var pDoc = window.parent.document.documentElement;
if (pDoc && (pDoc.classList.contains('dark') || pDoc.classList.contains('zalnet-dark') || pDoc.getAttribute('data-theme') === 'dark')) {
return true;
}
}
} catch (e) {}
try {
var keys = ['zalnet_theme', 'zalnet-theme', 'theme', 'color-theme', 'zalnetTheme'];
for (var i = 0; i < keys.length; i++) {
var v = String(localStorage.getItem(keys[i]) || '').toLowerCase();
if (v === 'dark' || v.indexOf('"dark"') !== -1) return true;
if (v === 'light' || v.indexOf('"light"') !== -1) return false;
}
} catch (e) {}
return false;
}
docEl.classList.add('zalnet-v910-booting');
if (detectInitialDark()) {
docEl.classList.add('zalnet-v910-boot-dark');
}
function reveal() {
if (revealed) return;
revealed = true;
docEl.classList.remove('zalnet-v910-booting');
docEl.classList.add('zalnet-v910-revealing');
setTimeout(function() {
docEl.classList.remove('zalnet-v910-revealing');
docEl.classList.remove('zalnet-v910-boot-dark');
}, 140);
}
function scheduleReveal() {
setTimeout(function() {
if (typeof requestAnimationFrame === 'function') {
requestAnimationFrame(function() {
requestAnimationFrame(reveal);
});
} else {
reveal();
}
}, 150);
}
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', scheduleReveal, { once: true });
} else {
scheduleReveal();
}
setTimeout(reveal, 700);
})();
