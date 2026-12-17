# Identidade visual (pendente)

> ⚠️ **Nenhuma definição foi feita ainda.** Até lá, o desenvolvimento usa placeholders (nome "Remote Code", ícone genérico e paleta neutra) centralizados em um único arquivo de marca, para a troca ser trivial. Prazo: antes da **Fase 6** do [plano](./implementation-plan.md).

## 1. Nome

- [ ] Nome do produto
- [ ] `displayName` da extensão VS Code
- [ ] ID da extensão (`publisher.name`) e publisher no Marketplace
- [ ] `name` e `short_name` do PWA (`short_name` com até ~12 caracteres)
- [ ] Domínio/subdomínio do relay e do PWA na Cloudflare

## 2. Logo

- [ ] Ícone principal em SVG vetorial
- [ ] Variação monocromática

| Arquivo | Tamanho | Uso |
|---|---|---|
| `icon.png` | 128×128 | Extensão (Marketplace) |
| `activitybar.svg` | 24×24, monocromático | Activity Bar do VS Code |
| `pwa-192.png` / `pwa-512.png` | 192 / 512 | Manifest do PWA |
| `maskable-192.png` / `maskable-512.png` | 192 / 512, área segura de 80% | Ícones adaptativos do Android |
| `apple-touch-icon.png` | 180×180 | iOS (adicionar à tela inicial) |
| `favicon.svg` / `favicon.ico` | — | Navegador |
| Splash / screenshots | variados | Manifest (instalação mais rica) |

## 3. Paleta de cores

Definir os valores para **os dois temas**, com contraste mínimo WCAG AA (4.5:1 para texto).

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--accent` | | | Cor primária, botões e links |
| `--accent-fg` | | | Texto sobre a cor primária |
| `--bg` | | | Fundo da aplicação |
| `--surface` | | | Cards, sheets, composer |
| `--border` | | | Bordas e divisores |
| `--fg` | | | Texto principal |
| `--muted` | | | Texto secundário |
| `--success` | | | Aprovado, conectado |
| `--warning` | | | Aguardando aprovação |
| `--danger` | | | Erro, rejeitar, desconectado |
| `--info` | | | Informativo |

- [ ] `theme-color` / `background_color` do manifest (claro e escuro)
- [ ] `galleryBanner.color` + `theme` da extensão no Marketplace

## 4. Tipografia (opcional)

- [ ] Fonte da interface
- [ ] Fonte monoespaçada (blocos de código)
