loadState()
  .then(render)
  .catch((e) => {
    $("main").textContent = e.message;
  });
