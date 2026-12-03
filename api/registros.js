const { MongoClient, ObjectId } = require("mongodb");

let cachedClientPromise = null;

async function conectarBanco() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB || "teste_basico";

  if (!uri) {
    throw new Error("A variável MONGODB_URI não foi configurada.");
  }

  if (!cachedClientPromise) {
    const client = new MongoClient(uri);
    cachedClientPromise = client.connect().catch((erro) => {
      cachedClientPromise = null;
      throw erro;
    });
  }

  const client = await cachedClientPromise;
  return client.db(dbName);
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  try {
    const db = await conectarBanco();
    const colecao = db.collection("registros");

    // TESTAR: GET /api/registros?acao=status
    if (req.method === "GET" && req.query.acao === "status") {
      await db.command({ ping: 1 });
      return res.status(200).json({
        sucesso: true,
        mensagem: "Conexão com MongoDB funcionando!",
        banco: db.databaseName
      });
    }

    // LISTAR: GET /api/registros
    if (req.method === "GET") {
      const registros = await colecao
        .find({})
        .sort({ criadoEm: -1 })
        .limit(100)
        .toArray();

      return res.status(200).json({ sucesso: true, registros });
    }

    // CADASTRAR: POST /api/registros
    if (req.method === "POST") {
      const nome = String(req.body?.nome || "").trim();

      if (!nome) {
        return res.status(400).json({
          sucesso: false,
          mensagem: "Informe um nome."
        });
      }

      const resultado = await colecao.insertOne({
        nome,
        criadoEm: new Date()
      });

      return res.status(201).json({
        sucesso: true,
        mensagem: "Registro salvo no MongoDB!",
        id: resultado.insertedId
      });
    }

    // EXCLUIR: DELETE /api/registros?id=ID
    if (req.method === "DELETE") {
      const id = String(req.query.id || "");

      if (!ObjectId.isValid(id)) {
        return res.status(400).json({
          sucesso: false,
          mensagem: "ID inválido."
        });
      }

      const resultado = await colecao.deleteOne({
        _id: new ObjectId(id)
      });

      if (resultado.deletedCount === 0) {
        return res.status(404).json({
          sucesso: false,
          mensagem: "Registro não encontrado."
        });
      }

      return res.status(200).json({
        sucesso: true,
        mensagem: "Registro excluído."
      });
    }

    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({
      sucesso: false,
      mensagem: "Método não permitido."
    });
  } catch (erro) {
    console.error("Erro na API:", erro);
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro no servidor ou na conexão com o banco.",
      detalhe: process.env.NODE_ENV === "development" ? erro.message : undefined
    });
  }
};