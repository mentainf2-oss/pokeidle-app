# PokeIdle App

Userscript do Tampermonkey para o [PokeIdle](https://pokeidle.io): análise do mercado (Coins e Gemas), o que vender das casas e por quanto, lucro do boss e das revendas, estudos e avisos. Só consulta e mostra: quem joga, compra e vende é a pessoa.

## App de PC (sem Tampermonkey)

A pasta [desktop/](desktop/) tem o app de PC: o PokeIdle App rodando em até 4 contas, com a aba Painel (resultado do dia, parecer diário, catálogo de decisões e controle das contas), contas irmãs e papéis. Baseado no Idleterino (MIT). Veja [desktop/README.md](desktop/README.md).

## Instalar (Tampermonkey)

1. Instale a extensão Tampermonkey no navegador.
2. Abra [pokeidle-app.user.js (raw)](https://raw.githubusercontent.com/mentainf2-oss/pokeidle-app/main/pokeidle-app.user.js). O Tampermonkey mostra a tela de instalação: clique em **Instalar**.
3. Abra o jogo em https://pokeidle.io/app. O painel aparece no canto da tela.

O Tampermonkey busca as versões novas sozinho neste mesmo endereço. Para buscar na hora: painel do Tampermonkey → **Procurar atualizações de scripts**.

## Segurança

- Os Termos de Uso do jogo (revisão de 28/12/2026, seção 5) permitem ferramentas que só consultam dados; jogar, clicar ou negociar pela pessoa, só a automação do próprio jogo. Por isso o app não tem mais código que compre, venda, negocie ou jogue. Ao servidor do jogo ele só pede leituras (mercado, histórico da própria conta e rankings), com intervalo e teto por minuto.

## Créditos

O preço em Gemas usa o motor do [Precificador de Pokémon](https://github.com/briaoale/precificador-pokemon), © 2026 briaoAle, licença MIT, copiado e adaptado dentro do script. Os dados de vendas vêm do site dele (`precos.json`), lidos como JSON.

## Histórico

Veja [CHANGELOG.md](CHANGELOG.md).
