// Função de servidor do Painel Ampliv (Vercel).
// Lê o token da Meta da variável de ambiente META_ACCESS_TOKEN e chama a
// Graph API somente para leitura. O token nunca vai para o navegador.
import { transformar } from "../lib/transform.js";

// Lista permitida no servidor: só estes clientes podem ser consultados.
const CLIENTES = {
  naty: { nome: "Naty Doces", conta: "912381675922956" },
  pedrinho: { nome: "Pedrinho Pizzaria", conta: "138848816203659" },
  mundo: { nome: "Mundo dos Heróis", conta: "1753440622157308" },
};

const VERSAO = "v21.0";
const CAMPOS_CONTA =
  "spend,impressions,reach,clicks,inline_link_clicks,actions,action_values";
const CAMPOS_CAMPANHA = "campaign_id,campaign_name,objective," + CAMPOS_CONTA;

function dataValida(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
  const d = new Date(s + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

async function buscarInsights(conta, level, fields, since, until, token) {
  const dados = [];
  let after = null;
  for (let pagina = 0; pagina < 10; pagina++) {
    const params = new URLSearchParams({
      level,
      fields,
      time_range: JSON.stringify({ since, until }),
      limit: "200",
    });
    if (after) params.set("after", after);
    const resp = await fetch(
      `https://graph.facebook.com/${VERSAO}/act_${conta}/insights?${params}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const erro = new Error(body?.error?.message || `Meta respondeu ${resp.status}`);
      erro.status = resp.status;
      erro.codigo = body?.error?.code;
      throw erro;
    }
    dados.push(...(body.data || []));
    after = body.paging?.cursors?.after;
    if (!after || !body.paging?.next) break;
  }
  return dados;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ erro: "Método não permitido." });
  }
  const { cliente, since, until } = req.query || {};
  const alvo = CLIENTES[cliente];
  if (!alvo) {
    return res.status(400).json({ erro: "Cliente não reconhecido." });
  }
  if (!dataValida(since) || !dataValida(until) || since > until) {
    return res.status(400).json({ erro: "Período inválido. Confira as datas inicial e final." });
  }
  const dias = (new Date(until) - new Date(since)) / 86400000 + 1;
  if (dias > 366) {
    return res.status(400).json({ erro: "Período muito longo. Escolha no máximo 366 dias." });
  }
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) {
    return res.status(500).json({
      erro: "Servidor sem o token da Meta configurado (variável META_ACCESS_TOKEN).",
    });
  }
  try {
    const [contaRows, campanhaRows] = await Promise.all([
      buscarInsights(alvo.conta, "account", CAMPOS_CONTA, since, until, token),
      buscarInsights(alvo.conta, "campaign", CAMPOS_CAMPANHA, since, until, token),
    ]);
    const resultado = transformar({
      cliente,
      nome: alvo.nome,
      since,
      until,
      conta: contaRows[0] || null,
      campanhas: campanhaRows,
    });
    res.setHeader("Cache-Control", "private, max-age=120");
    return res.status(200).json(resultado);
  } catch (e) {
    if (e.codigo === 200 || e.status === 403) {
      return res.status(403).json({
        erro: `${alvo.nome} ainda não tem permissão de leitura liberada para o usuário do sistema da Ampliv. Atribua a conta ao "Ampliv Dados" no Business Manager (Ver desempenho) e tente de novo.`,
      });
    }
    if (e.codigo === 190) {
      return res.status(502).json({
        erro: "O token da Meta expirou ou foi revogado. Gere um novo no Business Manager e atualize a variável META_ACCESS_TOKEN.",
      });
    }
    return res.status(502).json({
      erro: "A Meta não respondeu como esperado agora. Tente de novo em alguns minutos.",
    });
  }
}
