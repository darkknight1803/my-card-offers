// Static SEO pages are generated at build time; hide any offer whose
// stated validity has passed since the build so a stale deploy never
// presents an expired offer as current. (Crawlers still see the date
// printed on the card; the next build removes it from the HTML.)
(function () {
  var today = new Date();
  var iso = today.getFullYear() + "-" +
    String(today.getMonth() + 1).padStart(2, "0") + "-" +
    String(today.getDate()).padStart(2, "0");
  var cards = document.querySelectorAll("[data-valid-till]");
  var live = 0;
  cards.forEach(function (card) {
    var till = card.getAttribute("data-valid-till");
    if (till && till < iso) {
      card.hidden = true;
    } else {
      live += 1;
    }
  });
  var counter = document.querySelector("[data-live-count]");
  if (counter) counter.textContent = String(live);
  var empty = document.querySelector("[data-all-expired]");
  if (empty && live === 0) empty.hidden = false;
})();
