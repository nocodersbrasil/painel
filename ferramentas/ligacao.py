"""Lê o ligacao.txt, onde o aluno cola o endereço e a chave publicável do Supabase dele.

Usa só o que já vem no Python. Nunca mostra o que leu: só diz o que está errado.
"""

import re
from pathlib import Path

ARQUIVO = Path(__file__).resolve().parent.parent / "ligacao.txt"
ENDERECO = re.compile(r"(https://[a-z0-9]{10,40}\.supabase\.co)(/.*)?")
CHAVE = re.compile(r"sb_publishable_[A-Za-z0-9_-]{10,200}")


def ler(arquivo=None):
    """{} sem configuração, {"problema": ...} se algo está errado, ou {"endereco": ..., "chave": ...}."""
    try:
        linhas = Path(arquivo or ARQUIVO).read_text(encoding="utf-8-sig").splitlines()
    except FileNotFoundError:
        return {}
    except (OSError, UnicodeDecodeError):
        return {"problema": "Não consegui ler o ligacao.txt. Apague-o, copie o ligacao.modelo.txt com o nome ligacao.txt e preencha de novo."}
    valores = dict(linha.split("=", 1) for linha in linhas if "=" in linha and not linha.lstrip().startswith("#"))
    valores = {nome.strip().upper(): valor.strip().strip("\"'") for nome, valor in valores.items()}
    if any("sb_secret_" in linha for linha in linhas if not linha.lstrip().startswith("#")):
        return {"problema": "O ligacao.txt está com a chave secreta, que não pode ser usada aqui. Apague-a do arquivo e cole a Publishable key, que começa com sb_publishable_."}
    if not valores.get("ENDERECO") and not valores.get("CHAVE"):
        return {}
    endereco = ENDERECO.fullmatch(valores.get("ENDERECO", ""))
    if not endereco:
        return {"problema": "O ENDERECO do ligacao.txt não está certo. Copie de novo a Project URL: ela começa com https:// e termina com .supabase.co."}
    if not CHAVE.fullmatch(valores.get("CHAVE", "")):
        return {"problema": "A CHAVE do ligacao.txt não está certa. Copie de novo a Publishable key: ela começa com sb_publishable_."}
    return {"endereco": endereco[1], "chave": valores["CHAVE"]}
