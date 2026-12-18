import type { ServeGuideStyleId } from './types';

export interface ServeGuideEntry {
  id: ServeGuideStyleId;
  name: string;
  subtitle: string;
  description: string;
  tip: string;
  accentHex: string;
  /** Lightweight inline SVG trajectory illustration reusing beach court colors */
  illustrationSvg: string;
}

function makeServeSvg(accent: string, pathD: string, jumper: boolean, runArrow = false): string {
  return `<svg viewBox="0 0 220 76" width="220" height="76" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="0" y="0" width="220" height="76" rx="10" fill="rgba(10, 24, 44, 0.72)"/>
    <line x1="12" y1="62" x2="208" y2="62" stroke="#f3d5a5" stroke-width="3" stroke-linecap="round"/>
    <line x1="112" y1="30" x2="112" y2="62" stroke="#ffffff" stroke-width="2.5"/>
    <line x1="108" y1="30" x2="116" y2="30" stroke="#ff6b6b" stroke-width="2.5"/>
    ${runArrow ? `<path d="M18 56 L36 56 M32 52 L37 56 L32 60" stroke="#ffd43b" stroke-width="2" fill="none" stroke-linecap="round"/>` : ''}
    <circle cx="${jumper ? 46 : 36}" cy="${jumper ? 33 : 45}" r="4.5" fill="#63e6be"/>
    <line x1="${jumper ? 46 : 36}" y1="${jumper ? 38 : 50}" x2="${jumper ? 46 : 36}" y2="${jumper ? 51 : 60}" stroke="#63e6be" stroke-width="3" stroke-linecap="round"/>
    <path d="${pathD}" stroke="${accent}" stroke-width="2.8" stroke-dasharray="5 3" fill="none" stroke-linecap="round"/>
    <circle cx="${jumper ? 52 : 44}" cy="${jumper ? 24 : 43}" r="4.2" fill="#ffe066" stroke="#102033" stroke-width="1"/>
  </svg>`;
}

/**
 * Optional reference guide for serve styles accessible inside Training Mode.
 * Pure reference content — never forced as a popup or mandatory tutorial.
 */
export const SERVE_GUIDE_STYLES: readonly ServeGuideEntry[] = [
  {
    id: 'standing',
    name: 'Standing Serve',
    subtitle: 'Saque em pé • Seguro e controlado',
    description:
      'Saque executado com os pés no chão, sem precisar saltar. Ideal para garantir regularidade e direcionar a bola em espaços abertos.',
    tip: 'Segure Clique Esq / J no chão para regular a força na faixa dourada e mire com o mouse nos cantos.',
    accentHex: '#63e6be',
    illustrationSvg: makeServeSvg('#63e6be', 'M44 43 Q112 8 188 58', false),
  },
  {
    id: 'jump',
    name: 'Jump Serve',
    subtitle: 'Saque com salto • Maior ângulo e força',
    description:
      'Saque executado no ar após lançar a bola para cima, buscando contato mais alto, trajetória mais agressiva e maior potência.',
    tip: 'Use Clique Dir / K para lançar a bola à sua frente, salte com Espaço e golpeie no topo do pulo com Clique Esq / J.',
    accentHex: '#4dabf7',
    illustrationSvg: makeServeSvg('#4dabf7', 'M52 24 Q112 12 190 59', true),
  },
  {
    id: 'jump_curve',
    name: 'Jump Curve Serve',
    subtitle: 'Saque viagem com curva lateral',
    description:
      'Saque com salto que permite direcionar a trajetória em arco para a esquerda ou direita, dificultando a leitura da recepção.',
    tip: 'Lance ligeiramente deslocado lateralmente com o mouse e mire nas linhas laterais no momento da cortada no ar.',
    accentHex: '#da77f2',
    illustrationSvg: makeServeSvg('#da77f2', 'M52 24 C95 6 142 36 196 58', true),
  },
  {
    id: 'jump_float',
    name: 'Jump Float Serve',
    subtitle: 'Saque flutuante com salto',
    description:
      'Saque com salto e pouca rotação, usando lançamento mais baixo/controlado para gerar queda curta e trajetória menos previsível.',
    tip: 'Escolha um lançamento de altura baixa a média (tonalidade clara) e golpeie com controle próximo à zona central.',
    accentHex: '#3bc9db',
    illustrationSvg: makeServeSvg('#3bc9db', 'M52 24 Q96 18 128 24 T172 58', true),
  },
  {
    id: 'power',
    name: 'Power Serve',
    subtitle: 'Saque de alta potência',
    description:
      'Saque ofensivo que combina lançamento alto, bom posicionamento sob a bola e contato preciso no ar para maximizar a velocidade.',
    tip: 'Carregue o lançamento até a faixa alta/vermelha com Clique Dir / K e acerte o timing PERFECT no ponto máximo do salto.',
    accentHex: '#ff922b',
    illustrationSvg: makeServeSvg('#ff922b', 'M52 22 L114 27 L196 59', true),
  },
  {
    id: 'super_power',
    name: 'SUPER Power Serve',
    subtitle: 'Corrida de aproximação + potência máxima',
    description:
      'Saque de potência máxima utilizando lançamento bem alto à frente, corrida de aproximação atrás da linha, salto explosivo e contato perfeito.',
    tip: 'Posicione-se recuado na zona de saque, lance no nível máximo (vermelho intenso) próximo à linha, embale com W, salte e corte no ápice!',
    accentHex: '#ff4d4f',
    illustrationSvg: makeServeSvg('#ff4d4f', 'M52 20 L114 25 L202 60', true, true),
  },
];

export function getServeGuideById(id: ServeGuideStyleId): ServeGuideEntry {
  return SERVE_GUIDE_STYLES.find((s) => s.id === id) ?? SERVE_GUIDE_STYLES[0];
}
