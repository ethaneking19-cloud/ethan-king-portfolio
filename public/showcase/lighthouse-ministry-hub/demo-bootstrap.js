(function () {
  var key = "ministryPointsStateV1";
  try {
    if (!localStorage.getItem(key) && window.LIGHTHOUSE_DEMO_SEED) {
      localStorage.setItem(key, JSON.stringify(window.LIGHTHOUSE_DEMO_SEED));
    }
  } catch (error) {
    console.warn("Lighthouse demo sample data could not be stored.", error);
  }
})();
