// Transforma insights crus da Marketing API (conta + campanhas) no formato
// do modelo de relatório da Ampliv. Função pura: sem rede, sem token.

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function acao(row, tipo) {
  const item = (row?.actions || []).find((a) => a.action_type === tipo);
  return item ? num(item.value) : null;
}

function valorAcao(row, tipo) {
  const item = (row?.action_values || []).find((a) => a.action_type === tipo);
  return item ? num(item.value) : null;
}

const OBJETIVOS = {
  OUTCOME_SALES: "Vendas",
  OUTCOME_ENGAGEMENT: "Engajamento / mensagens",
  OUTCOME_TRAFFIC: "Tráfego",
  OUTCOME_LEADS: "Leads",
  OUTCOME_AWARENESS: "Reconhecimento",
  LINK_CLICKS: "Tráfego",
  POST_ENGAGEMENT: "Engajamento",
  MESSAGES: "Mensagens",
  CONVERSIONS: "Vendas",
};

function periodoLabel(since, until) {
  const f = (d) => {
    const [y, m, day] = d.split("-");
    return { y, m, day };
  };
  const a = f(since);
  const b = f(until);
  if (a.y === b.y && a.m === b.m) return `${a.day}–${b.day}/${b.m}/${b.y}`;
  if (a.y === b.y) return `${a.day}/${a.m}–${b.day}/${b.m}/${b.y}`;
  return `${a.day}/${a.m}/${a.y}–${b.day}/${b.m}/${b.y}`;
}

export function transformar({ cliente, nome, since, until, conta, campanhas }) {
  const rows = (campanhas || []).filter((c) => num(c.spend) > 0);
  const investimento = conta ? num(conta.spend) : rows.reduce((s, c) => s + num(c.spend), 0);

  const vendasRows = rows.filter((c) => c.objective === "OUTCOME_SALES" || c.objective === "CONVERSIONS");
  const vendasInv = vendasRows.reduce((s, c) => s + num(c.spend), 0);
  const compras = vendasRows.reduce((s, c) => s + (acao(c, "omni_purchase") || 0), 0);
  const valorConversao = vendasRows.reduce((s, c) => s + (valorAcao(c, "omni_purchase") || 0), 0);
  const temVendas = vendasInv > 0;

  const interacoesPartes = [];
  let interacoes = 0;
  for (const [tipo, rotulo] of [
    ["post_reaction", "reações"],
    ["comment", "comentários"],
    ["onsite_conversion.post_save", "salvamentos"],
    ["post", "compartilhamentos"],
  ]) {
    const v = conta ? acao(conta, tipo) : null;
    if (v) {
      interacoes += v;
      interacoesPartes.push(`${Math.round(v).toLocaleString("pt-BR")} ${rotulo}`);
    }
  }

  const cliques = conta ? num(conta.inline_link_clicks) || acao(conta, "link_click") : null;
  const visitas = conta ? acao(conta, "landing_page_view") : null;
  const conversas = conta ? acao(conta, "onsite_conversion.messaging_conversation_started_7d") : null;

  const funil = [];
  const etapa = (nomeEtapa, valor, complemento) => {
    if (valor != null && valor > 0) {
      funil.push(complemento ? [nomeEtapa, valor, complemento] : [nomeEtapa, valor]);
    }
  };
  if (conta) {
    etapa("Visualizações", num(conta.impressions));
    etapa("Alcance", num(conta.reach));
    etapa("Engajamento", acao(conta, "post_engagement"));
    etapa("Interações", interacoes || null, interacoesPartes.join(" · ") || undefined);
    etapa("Cliques no link", cliques);
    etapa("Visitas", visitas);
    // Nas vendas, o funil fecha com Compras como etapa final.
    if (temVendas) etapa("Compras", compras || null);
    // Seguidores novos não vêm da Marketing API e não entram no painel.
  }

  const detalhe = (c) => ({
    nome: c.campaign_name || "Campanha sem nome",
    objetivo: OBJETIVOS[c.objective] || "Campanha",
    investimento: num(c.spend),
    conversas: acao(c, "onsite_conversion.messaging_conversation_started_7d"),
    cliques: num(c.inline_link_clicks) || acao(c, "link_click"),
    compras: acao(c, "omni_purchase"),
    valorConversao: valorAcao(c, "omni_purchase"),
  });

  const ordenadas = [...rows].sort((a, b) => num(b.spend) - num(a.spend));

  return {
    cliente,
    nome,
    periodo: periodoLabel(since, until),
    since,
    until,
    investimento,
    tipo: temVendas ? "vendas" : "funil",
    retorno: temVendas && valorConversao > 0 ? valorConversao : null,
    vendas: temVendas
      ? {
          investimento: vendasInv,
          compras,
          valorConversao,
          roas: vendasInv > 0 && valorConversao > 0 ? valorConversao / vendasInv : null,
          investimentoPorCompra: compras > 0 ? vendasInv / compras : null,
          campanhas: vendasRows
            .sort((a, b) => num(b.spend) - num(a.spend))
            .map(detalhe),
        }
      : null,
    funil,
    conversas,
    cliques,
    visitas,
    seguidores: null, // não exposto pela Marketing API
    campanhas: ordenadas.map(detalhe),
    outrasCampanhas: temVendas
      ? ordenadas.filter((c) => !vendasRows.includes(c)).map(detalhe)
      : [],
  };
}
