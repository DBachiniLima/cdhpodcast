// Marcações de tempo: pulam o vídeo embutido para o ponto clicado.
(function () {
  var player = document.getElementById('player');
  if (player) {
    var enviar = function (func, args) {
      player.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*');
    };
    document.addEventListener('click', function (e) {
      var link = e.target.closest && e.target.closest('a.tempo');
      if (!link) return;
      e.preventDefault();
      enviar('seekTo', [Number(link.dataset.t), true]);
      enviar('playVideo');
      player.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  // Filtro por série na página inicial.
  var botoes = document.querySelectorAll('.filtros button');
  botoes.forEach(function (botao) {
    botao.addEventListener('click', function () {
      var filtro = botao.dataset.filtro;
      botoes.forEach(function (b) { b.classList.toggle('ativo', b === botao); });
      document.querySelectorAll('.cartao').forEach(function (c) {
        c.hidden = !!filtro && c.dataset.serie !== filtro;
      });
    });
  });
})();
