"""Monta a pasta publicar/painel, a única que vai para a internet, e confere arquivo por arquivo.

Não publica nada: quem sobe a pasta é o aluno ou o Claude, no site da Cloudflare. Usa só o que já vem no Python.
"""

import json
import re
import sys
from pathlib import Path

import ligacao
import protecoes

PROJETO = Path(__file__).resolve().parent.parent
FRONT = PROJETO / "front"
SAIDA = PROJETO / "publicar" / "painel"
TIPOS = {".html", ".css", ".js", ".svg"}
PROIBIDO = {
    "a chave secreta do Supabase": r"sb_secret_|service_role",
    "outra chave ou crachá": r"eyJ[A-Za-z0-9_-]{30,}|AIza[A-Za-z0-9_-]{20,}|PRIVATE KEY",
    "um e-mail": r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}",
    "um caminho deste computador": r"[A-Za-z]:[\\/]+Users",
}


def montar(front, config):
    """{nome: conteúdo} do que vai para a internet: as telas, a ligação e as travas. Sem os dados de exemplo."""
    arquivos = {}
    for caminho in sorted(front.rglob("*")):
        nome = caminho.relative_to(front).as_posix()
        if caminho.is_file() and not nome.startswith("exemplo/"):
            if caminho.suffix not in TIPOS:
                raise ValueError(f"Não sei se este arquivo pode ir para a internet: front/{nome}")
            arquivos[nome] = caminho.read_bytes()
    arquivos["config.json"] = json.dumps(config).encode()
    travas = protecoes.cabecalhos(config["endereco"], na_internet=True)
    arquivos["_headers"] = ("/*\n" + "".join(f"  {nome}: {valor}\n" for nome, valor in travas.items())).encode()
    for nome, conteudo in arquivos.items():
        texto = conteudo.decode("utf-8")
        for o_que, padrao in PROIBIDO.items():
            if re.search(padrao, texto):
                raise ValueError(f"Parei: encontrei {o_que} em {nome}. Nada foi montado.")
        if nome != "config.json" and "sb_publishable_" in texto:
            raise ValueError(f"Parei: a chave Publishable só pode estar no config.json, e está em {nome}.")
    return arquivos


def gravar(arquivos, saida):
    """Nunca apaga nada: se houver na pasta algo que não é do site, para e diz o que é."""
    estranhos = [c.relative_to(saida).as_posix() for c in sorted(saida.rglob("*")) if c.is_file() and c.relative_to(saida).as_posix() not in arquivos]
    if estranhos:
        raise ValueError(f"A pasta {saida.parent.name}/{saida.name} tem algo que não é do site: {', '.join(estranhos)}.\n"
                         "Tire de lá e abra o publicar.bat de novo.")
    for nome, conteudo in arquivos.items():
        destino = saida / nome
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(conteudo)


def main():
    config = ligacao.ler()
    if not config.get("endereco"):
        print(config.get("problema") or "Falta ligar o painel ao Supabase. Isso é feito na aula 7.03, no arquivo ligacao.txt.")
        return 1
    try:
        arquivos = montar(FRONT, config)
        gravar(arquivos, SAIDA)
    except (ValueError, OSError) as erro:
        print(erro if isinstance(erro, ValueError) else "Não consegui gravar a pasta publicar. Feche o que estiver usando ela e tente de novo.")
        return 1
    print(f"Pronto. Estes {len(arquivos)} arquivos vão para a internet, e nada mais:\n")
    for nome, conteudo in arquivos.items():
        print(f"  {nome:<28} {len(conteudo):>7} bytes")
    print("\nConferi: nenhuma chave secreta, senha, e-mail, teste ou dado de exemplo."
          "\nO config.json leva o endereço do Supabase e a chave Publishable, que é feita para ficar à vista: sem o login do dono, ela não abre nada."
          f"\n\nA pasta para subir é:\n  {SAIDA}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
