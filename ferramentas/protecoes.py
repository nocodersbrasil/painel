"""As travas que o site manda o navegador obedecer. As mesmas neste PC e na internet."""


def cabecalhos(servico, na_internet=False):
    """servico é o endereço do Supabase do aluno: o único lugar de fora com quem a página pode falar."""
    travas = {
        # Código só do próprio site. Nenhum outro site pode abrir o painel dentro dele.
        "Content-Security-Policy": f"default-src 'self'; connect-src 'self' {servico}; img-src 'self' {servico}; "
                                   f"media-src 'self' {servico}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
    }
    if na_internet:
        travas["Content-Security-Policy"] += "; upgrade-insecure-requests"
        travas |= {
            "Strict-Transport-Security": "max-age=31536000",  # só https
            "X-Frame-Options": "DENY",
            "X-Robots-Tag": "noindex, nofollow",  # não aparecer no Google
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            "Cache-Control": "no-cache",  # versão nova aparece na hora
        }
    return travas
