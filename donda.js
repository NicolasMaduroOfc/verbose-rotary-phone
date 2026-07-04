/**
 * SCRIPTANDO - Bookmarklet Premium V6 Refined
 * Created by Pajé
 * 
 * Refinamentos:
 * 1. Suporte completo para arrastar em mobile (touch events).
 * 2. Privacidade de IA: sem exposição de "Puter.js" ou lista de modelos.
 * 3. Nova estrutura: segundo botão leva a página "Automação" com botão resolver.
 * 4. Otimização de créditos: mudanças eficientes e diretas.
 */

(() => {
    if (window.scriptando_loaded) {
        console.log("SCRIPTANDO já está em execução.");
        return;
    }
    window.scriptando_loaded = true;

    const PREFIX = 'scriptando-';
    const LOGO_URL = 'https://iili.io/C7kiXTu.png';

    // Configuração dos modelos de IA (privado, não exibido ao usuário)
    const IA_CONFIG = {
        puter: {
            enabled: true,
            models: [
                "gpt-4o",
                "claude-3-5-sonnet",
                "llama-3.1-405b",
                "gemini-1.5-pro",
                "mistral-large"
            ]
        }
    };

    // ============================================================
    // FUNÇÕES DE CARREGAMENTO E DEPENDÊNCIAS
    // ============================================================

    function carregarDependencias() {
        return new Promise((resolve, reject) => {
            if (typeof puter !== 'undefined') {
                resolve();
                return;
            }
            const script = document.createElement('script');
            script.src = 'https://js.puter.com/v2/';
            script.onload = () => {
                console.log("Sistema de IA carregado com sucesso.");
                resolve();
            };
            script.onerror = (e) => {
                console.error("Erro ao carregar sistema de IA:", e);
                reject(e);
            };
            document.head.appendChild(script);
        });
    }

    // ============================================================
    // FUNÇÕES DE CAPTURA E RESOLUÇÃO DE QUESTÕES
    // ============================================================

    async function capturarDadosDaQuestao() {
        const elementoPergunta = document.querySelector('.question-text-color, [data-testid="question-container-text"], .q-text');
        const textoPergunta = elementoPergunta ? elementoPergunta.innerText.trim() : "";

        const elementoImagemQuestao = document.querySelector('img[data-testid="question-container-image"], .question-image img');
        const urlImagemQuestao = elementoImagemQuestao ? elementoImagemQuestao.src : null;

        let tipo = "multiple-choice";

        const isMultipleResponse = document.querySelectorAll('input[type="checkbox"], .option-checkbox').length > 0;
        if (isMultipleResponse) tipo = "multiple-response";

        const inputElement = document.querySelector('input[type="text"], textarea, .cloze-input, .open-ended-input');
        if (inputElement) {
            if (inputElement.tagName.toLowerCase() === 'textarea' || inputElement.classList.contains('open-ended-input')) {
                tipo = "open-ended";
            } else {
                tipo = "fill-in-the-blank";
            }
        }

        if (document.querySelector('.match-container, .drag-drop-item')) tipo = "match";

        const elementosOpcoes = document.querySelectorAll('.option, [data-testid^="option-"], .answer-option');
        const listaOpcoes = await Promise.all(Array.from(elementosOpcoes).map(async (el, index) => {
            const imgElement = el.querySelector('img');
            const imageUrl = imgElement ? imgElement.src : null;
            return {
                texto: el.innerText.trim(),
                imagem: imageUrl,
                elemento: el,
                index: index
            };
        }));

        const temOpcoesComImagem = listaOpcoes.some(opt => opt.imagem !== null);
        if (temOpcoesComImagem && (!textoPergunta || urlImagemQuestao)) {
            tipo = "image-choice";
        }

        if (textoPergunta || listaOpcoes.length > 0 || urlImagemQuestao) {
            return {
                pergunta: textoPergunta,
                imagemQuestao: urlImagemQuestao,
                opcoes: listaOpcoes,
                tipo: tipo
            };
        }
        return null;
    }

    async function chamarIA(instrucao, imagemQuestaoUrl = null, modelName, dadosQuestao = null) {
        let respostaBruta;
        console.log(`Enviando para sistema de IA:`, instrucao);

        try {
            if (IA_CONFIG.puter.enabled) {
                const contentArray = [];
                if (imagemQuestaoUrl) {
                    contentArray.push({ type: "image_url", image_url: { url: imagemQuestaoUrl } });
                }
                if (dadosQuestao && dadosQuestao.tipo === "image-choice" && dadosQuestao.opcoes.some(opt => opt.imagem)) {
                    dadosQuestao.opcoes.forEach((opt, i) => {
                        if (opt.imagem) {
                            contentArray.push({ type: "text", text: `Opção ${i + 1}:` });
                            contentArray.push({ type: "image_url", image_url: { url: opt.imagem } });
                        }
                    });
                }
                contentArray.push({ type: "text", text: instrucao });

                respostaBruta = await puter.ai.chat([{ role: "user", content: contentArray }], { model: modelName });

                return (respostaBruta.message ? respostaBruta.message.content : respostaBruta).toString().trim();
            }
        } catch (aiError) {
            console.error(`Erro na chamada do sistema de IA:`, aiError);
            throw new Error(`O sistema de IA não respondeu ou encontrou um erro.`);
        }
        return null;
    }

    async function executarResolucao() {
        if (IA_CONFIG.puter.enabled && !puter.auth.isSignedIn()) {
            console.log("Usuário não está autenticado. Tentando autenticar...");
            try {
                await puter.auth.signIn();
            } catch (e) {
                alert("Por favor, conecte-se ao sistema de IA para continuar.");
                return;
            }
        }

        const botaoResolver = document.getElementById(`${PREFIX}btn-resolver-perguntas`);
        if (botaoResolver) {
            botaoResolver.innerText = "Analisando...";
            botaoResolver.disabled = true;
        }

        try {
            const dados = await capturarDadosDaQuestao();
            if (!dados) {
                alert("Nenhuma questão detectada. Tente quando a pergunta aparecer.");
                if (botaoResolver) {
                    botaoResolver.innerText = "Resolver Perguntas";
                    botaoResolver.disabled = false;
                }
                return;
            }

            let instrucao = `Você é um especialista em resolver questões de provas e quizzes. Analise a seguinte questão com extrema atenção aos detalhes e forneça a resposta correta. Sua resposta DEVE ser APENAS o número da opção correta, sem NENHUM texto adicional, pontuação ou explicação. É CRÍTICO que a resposta seja SOMENTE o número.\n\n`;
            if (dados.pergunta) {
                instrucao += `Pergunta: ${dados.pergunta}\n`;
            }

            if (dados.tipo === "image-choice") {
                instrucao += `A questão pode ter uma pergunta em texto ou imagem, e as opções de resposta são IMAGENS. Sua tarefa é analisar cuidadosamente a pergunta e o CONTEÚDO VISUAL de CADA IMAGEM das opções. Cada imagem de opção será claramente rotulada como 'Opção 1:', 'Opção 2:', etc. Com base na sua análise visual e textual, identifique qual é a opção CORRETA.\n`;
                instrucao += `Sua resposta DEVE ser APENAS o NÚMERO da opção de imagem correta (ex: 2). É ABSOLUTAMENTE CRÍTICO que sua resposta seja SOMENTE um número inteiro, sem NENHUM texto, pontuação, ou caracteres adicionais. Se você não tiver certeza, forneça sua melhor estimativa como um número. O número deve corresponder a uma das opções visíveis. Se não for possível determinar, retorne 0.`
            } else if (dados.tipo === "fill-in-the-blank") {
                instrucao += "Esta é uma questão de preencher lacuna. Responda APENAS com o texto exato que deve ser digitado na lacuna, sem aspas ou explicações adicionais.";
            } else if (dados.tipo === "open-ended") {
                instrucao += "Esta é uma questão dissertativa/aberta que pede uma resposta pessoal ou explicativa. Escreva uma resposta completa, coerente e bem estruturada para esta pergunta.";
            } else if (dados.tipo === "match") {
                instrucao += "Esta é uma questão de relacionar pares. Responda no formato exato: 'Item A -> Resposta 1 | Item B -> Resposta 2'. Não adicione mais nenhum texto.";
            } else if (dados.tipo === "multiple-response") {
                instrucao += `Esta é uma questão de MÚLTIPLAS RESPOSTAS (pode haver mais de uma opção correta). Analise a pergunta e as opções.\nOpções:\n${dados.opcoes.map(o => (o.index + 1) + ". " + o.texto).join("\n")}\nResponda APENAS com os NÚMEROS das opções corretas, separados por vírgula (ex: 1, 3, 4). Não inclua nenhum outro texto.`;
            } else {
                instrucao += `Esta é uma questão de MÚLTIPLA ESCOLHA (apenas UMA resposta correta). Analise a pergunta e as opções.\nOpções:\n${dados.opcoes.map(o => (o.index + 1) + ". " + o.texto).join("\n")}\nSua resposta DEVE ser APENAS o NÚMERO da opção correta (ex: 2). É ABSOLUTAMENTE CRÍTICO que sua resposta seja SOMENTE um número inteiro, sem NENHUM texto, pontuação, ou caracteres adicionais. Se você não tiver certeza, forneça sua melhor estimativa como um número. Se não for possível determinar, retorne 0.`
            }

            const aiResponses = [];
            if (IA_CONFIG.puter.enabled && IA_CONFIG.puter.models.length > 0) {
                for (const model of IA_CONFIG.puter.models) {
                    try {
                        const response = await chamarIA(instrucao, dados.imagemQuestao, model, dados);
                        if (response) {
                            aiResponses.push({ response: response, source: model });
                        }
                    } catch (e) {
                        console.warn(`Modelo falhou:`, e);
                    }
                }
            }

            if (aiResponses.length === 0) {
                throw new Error("Nenhuma IA conseguiu gerar uma resposta. Verifique as configurações ou tente novamente.");
            }

            let respostaTexto = '';
            if (aiResponses.length === 1) {
                respostaTexto = aiResponses[0].response;
            } else {
                const responseCounts = {};
                aiResponses.forEach(res => {
                    responseCounts[res.response] = (responseCounts[res.response] || 0) + 1;
                });

                let mostFrequentResponse = '';
                let maxCount = 0;
                let bestModelResponse = '';

                for (const res in responseCounts) {
                    if (responseCounts[res] > maxCount) {
                        maxCount = responseCounts[res];
                        mostFrequentResponse = res;
                    }
                }

                const tiedResponses = Object.keys(responseCounts).filter(res => responseCounts[res] === maxCount);
                if (tiedResponses.length > 1) {
                    for (const model of IA_CONFIG.puter.models) {
                        const modelRes = aiResponses.find(r => r.source === model && tiedResponses.includes(r.response));
                        if (modelRes) {
                            bestModelResponse = modelRes.response;
                            break;
                        }
                    }
                    respostaTexto = bestModelResponse || mostFrequentResponse;
                } else {
                    respostaTexto = mostFrequentResponse;
                }
                console.log("Resposta por Consenso:", respostaTexto);
            }

            console.log("Sistema respondeu:", respostaTexto);

            if (dados.tipo === "fill-in-the-blank" || dados.tipo === "open-ended") {
                const input = document.querySelector('input[type="text"], textarea, .cloze-input, .open-ended-input');
                if (input) {
                    input.value = respostaTexto;
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                    input.dispatchEvent(new Event('change', { bubbles: true }));
                    input.style.border = '3px solid #ff2a2a';
                } else {
                    alert("Campo de texto não encontrado. Resposta sugerida: " + respostaTexto);
                }
            } else if (dados.tipo === "match") {
                alert("Questão de Relacionar: Verifique a resposta no console ou abaixo:\n" + respostaTexto);
            } else if (dados.tipo === "multiple-response" || dados.tipo === "image-choice") {
                const numeroEncontrado = respostaTexto.match(/\d+/g);
                let indicesCorretos = [];

                if (numeroEncontrado) {
                    numeroEncontrado.forEach(num => {
                        const idx = parseInt(num.trim()) - 1;
                        if (!isNaN(idx) && idx >= 0 && idx < dados.opcoes.length) {
                            indicesCorretos.push(idx);
                        }
                    });
                }

                let clicouAlguma = false;
                indicesCorretos.forEach(idx => {
                    if (dados.opcoes[idx]) {
                        const opt = dados.opcoes[idx];
                        opt.elemento.style.border = '5px solid #ff2a2a';
                        opt.elemento.style.boxShadow = '0 0 15px rgba(255, 42, 42, 0.8)';
                        opt.elemento.click();
                        clicouAlguma = true;
                    }
                });

                if (!clicouAlguma || indicesCorretos.length === 0) {
                    alert("O sistema não conseguiu identificar uma resposta clara. Resposta sugerida: " + respostaTexto);
                    if (botaoResolver) {
                        botaoResolver.disabled = false;
                    }
                    return;
                }
            } else {
                const numeroEncontrado = respostaTexto.match(/\d+/);
                let idxCorreto = -1;

                if (numeroEncontrado && numeroEncontrado.length > 0) {
                    const parsedNum = parseInt(numeroEncontrado[0].trim());
                    if (!isNaN(parsedNum) && parsedNum >= 1 && parsedNum <= dados.opcoes.length) {
                        idxCorreto = parsedNum - 1;
                    }
                }

                if (idxCorreto !== -1 && idxCorreto >= 0 && idxCorreto < dados.opcoes.length) {
                    const opcaoCorreta = dados.opcoes[idxCorreto];
                    opcaoCorreta.elemento.style.border = '5px solid #ff2a2a';
                    opcaoCorreta.elemento.style.boxShadow = '0 0 15px rgba(255, 42, 42, 0.8)';
                    opcaoCorreta.elemento.click();
                } else {
                    const respostaLower = respostaTexto.toLowerCase();
                    const opcaoCorreta = dados.opcoes.find(opt => {
                        const textoOpt = opt.texto.toLowerCase();
                        return textoOpt.includes(respostaLower) || respostaLower.includes(textoOpt);
                    });

                    if (opcaoCorreta) {
                        opcaoCorreta.elemento.style.border = '3px solid #ff2a2a';
                        opcaoCorreta.elemento.style.boxShadow = '0 0 15px rgba(255, 42, 42, 0.8)';
                        opcaoCorreta.elemento.click();
                    } else {
                        alert("O sistema não conseguiu identificar uma resposta clara. Resposta sugerida: " + respostaTexto);
                        if (botaoResolver) {
                            botaoResolver.disabled = false;
                        }
                        return;
                    }
                }
            }
        } catch (erro) {
            console.error("Erro:", erro);
            alert("Erro ao processar. " + erro.message);
        } finally {
            if (botaoResolver) {
                botaoResolver.innerText = "Resolver Perguntas";
                botaoResolver.disabled = false;
            }
        }
    }

    async function gerenciarConexao() {
        try {
            if (IA_CONFIG.puter.enabled && puter.auth.isSignedIn()) {
                await puter.auth.signOut();
                atualizarStatusConexao(false);
            } else {
                await puter.auth.signIn();
                atualizarStatusConexao(true);
            }
        } catch (e) {
            console.error(e);
            alert("Erro ao gerenciar conexão com o sistema de IA.");
        }
    }

    function atualizarStatusConexao(conectado) {
        const btnIA = document.getElementById(`${PREFIX}btn-ia`);
        if (btnIA) {
            btnIA.innerText = conectado ? "✅ Sistema Conectado" : "🔐 Conectar Sistema";
        }
    }

    // ============================================================
    // ESTILOS CSS
    // ============================================================

    const style = document.createElement('style');
    style.id = `${PREFIX}styles`;
    style.innerHTML = `
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@200;300;400;500&display=swap');

        .${PREFIX}overlay {
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(0, 0, 0, 0.85); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
            z-index: 9999999; display: flex; flex-direction: column;
            align-items: center; justify-content: center; color: white;
            font-family: 'Inter', -apple-system, sans-serif;
            transition: opacity 1s ease;
        }

        .${PREFIX}logo-init {
            width: 120px; opacity: 0; transform: scale(0.8);
            transition: all 1.5s cubic-bezier(0.2, 0.8, 0.2, 1);
        }
        .${PREFIX}logo-init.visible { opacity: 1; transform: scale(1); }

        .${PREFIX}loader-container {
            margin-top: 40px; width: 280px; opacity: 0;
            transition: opacity 0.5s ease; text-align: center;
        }
        .${PREFIX}loader-container.visible { opacity: 1; }

        .${PREFIX}progress-track {
            width: 100%; height: 3px; background: rgba(255, 255, 255, 0.1);
            border-radius: 10px; overflow: hidden; margin-bottom: 15px;
        }
        .${PREFIX}progress-fill {
            width: 0%; height: 100%; background: #fff;
            box-shadow: 0 0 10px rgba(255, 255, 255, 0.5);
            transition: width 0.2s linear;
        }

        .${PREFIX}status-text {
            font-size: 11px; font-weight: 300; letter-spacing: 1.5px;
            color: rgba(255, 255, 255, 0.5); height: 20px;
            text-transform: uppercase;
        }

        .${PREFIX}ball {
            position: fixed; top: 40px; left: 40px; width: 60px; height: 60px;
            background: rgba(20, 20, 20, 0.7); backdrop-filter: blur(20px);
            border-radius: 50%; display: flex; align-items: center; justify-content: center;
            cursor: move; z-index: 9999998; border: 1px solid rgba(255, 255, 255, 0.1);
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            opacity: 0; transform: scale(0);
            transition: opacity 0.5s, transform 0.5s;
            touch-action: none;
        }
        .${PREFIX}ball.visible { opacity: 1; transform: scale(1); }
        .${PREFIX}ball.hidden { opacity: 0; transform: scale(0); pointer-events: none; }
        .${PREFIX}ball img { width: 30px; pointer-events: none; }

        .${PREFIX}panel {
            position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
            width: 400px; max-width: 90vw; height: 480px;
            background: rgba(15, 15, 15, 0.75); backdrop-filter: blur(40px);
            border-radius: 24px; border: 1px solid rgba(255, 255, 255, 0.1);
            box-shadow: 0 30px 70px rgba(0,0,0,0.7); z-index: 10000001;
            display: none; flex-direction: column; overflow: hidden; opacity: 0;
            transition: opacity 0.4s ease;
            touch-action: none;
        }
        .${PREFIX}panel.open { display: flex; opacity: 1; }

        .${PREFIX}header {
            padding: 20px 25px; display: flex; align-items: center; justify-content: space-between;
            background: rgba(255, 255, 255, 0.03); cursor: move;
            touch-action: none;
        }
        .${PREFIX}brand { display: flex; align-items: center; gap: 10px; pointer-events: none; }
        .${PREFIX}title {
            font-size: 16px; font-weight: 300; letter-spacing: 2px;
            color: #fff;
        }
        .${PREFIX}controls { display: flex; gap: 15px; }
        .${PREFIX}ctrl-btn {
            background: none; border: none; color: #fff; cursor: pointer;
            font-size: 16px; opacity: 0.5; transition: 0.2s;
        }
        .${PREFIX}ctrl-btn:hover { opacity: 1; }

        .${PREFIX}content { flex: 1; padding: 30px; display: flex; flex-direction: column; gap: 15px; position: relative; }
        
        .${PREFIX}main-btn {
            background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.08);
            padding: 18px; border-radius: 15px; color: #fff; font-size: 14px; font-weight: 300;
            cursor: pointer; transition: 0.3s; text-align: center;
        }
        .${PREFIX}main-btn:hover { background: rgba(255, 255, 255, 0.12); border-color: rgba(255, 255, 255, 0.2); }

        .${PREFIX}glass-container {
            background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.05);
            padding: 20px; border-radius: 20px; display: flex; flex-direction: column; gap: 12px;
        }
        .${PREFIX}glass-desc { font-size: 12px; color: rgba(255,255,255,0.4); font-weight: 200; line-height: 1.5; }
        .${PREFIX}glass-btn {
            background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15);
            backdrop-filter: blur(10px); padding: 12px; border-radius: 12px; color: #fff;
            cursor: pointer; transition: 0.3s; font-weight: 300;
        }
        .${PREFIX}glass-btn:hover { background: rgba(255, 255, 255, 0.15); }

        .${PREFIX}view-page {
            position: absolute; top: 0; left: 100%; width: 100%; height: 100%;
            background: rgba(10, 10, 10, 0.98); transition: left 0.4s cubic-bezier(0.4, 0, 0.2, 1);
            padding: 30px; z-index: 10; display: flex; flex-direction: column;
            overflow-y: auto;
        }
        .${PREFIX}view-page.active { left: 0; }
        .${PREFIX}back-link {
            display: inline-flex; align-items: center; gap: 8px; color: rgba(255,255,255,0.4);
            cursor: pointer; font-size: 12px; margin-bottom: 20px;
        }

        .${PREFIX}footer { padding: 15px; text-align: center; border-top: 1px solid rgba(255,255,255,0.03); }
        .${PREFIX}footer-text { font-size: 10px; font-weight: 300; color: rgba(255,255,255,0.2); letter-spacing: 1px; }

        /* Tutorial */
        .${PREFIX}tuto-overlay {
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(0,0,0,0.5); z-index: 10000000; display: none;
            pointer-events: auto;
        }
        .${PREFIX}tuto-mask {
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            box-shadow: 0 0 0 9999px rgba(0,0,0,0.8); z-index: 10000001;
            border-radius: 12px; pointer-events: none; display: none;
        }
        .${PREFIX}tuto-balloon {
            position: fixed; background: #fff; color: #000; padding: 15px 20px;
            border-radius: 12px; font-size: 13px; z-index: 10000005;
            box-shadow: 0 15px 30px rgba(0,0,0,0.4); opacity: 0; transition: 0.3s;
            max-width: 220px; text-align: center; pointer-events: none;
        }
        .${PREFIX}tuto-balloon.visible { opacity: 1; }

        /* Resolver Perguntas Button */
        .${PREFIX}resolver-btn {
            background: linear-gradient(135deg, #d30000 0%, #ff2a2a 100%);
            border: none; color: #ffffff; font-size: 14px; font-weight: 700;
            text-transform: uppercase; letter-spacing: 0.5px;
            box-shadow: 0 4px 15px rgba(255, 42, 42, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.2);
            padding: 15px; border-radius: 12px; cursor: pointer;
            transition: all 0.2s ease; width: 100%;
        }
        .${PREFIX}resolver-btn:hover {
            box-shadow: 0 6px 25px rgba(255, 42, 42, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.3);
            transform: scale(1.02);
            background: linear-gradient(135deg, #e60000 0%, #ff4d4d 100%);
        }
        .${PREFIX}resolver-btn:active { transform: scale(0.98); }
        .${PREFIX}resolver-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    `;
    document.head.appendChild(style);

    const body = document.body;

    // ============================================================
    // CRIAÇÃO DOS ELEMENTOS HTML
    // ============================================================

    const overlay = document.createElement('div');
    overlay.className = `${PREFIX}overlay`;
    overlay.innerHTML = `
        <img src="${LOGO_URL}" class="${PREFIX}logo-init" id="${PREFIX}init-logo">
        <div class="${PREFIX}loader-container" id="${PREFIX}loader">
            <div class="${PREFIX}progress-track"><div class="${PREFIX}progress-fill" id="${PREFIX}progress"></div></div>
            <div class="${PREFIX}status-text" id="${PREFIX}status">INICIALIZANDO...</div>
        </div>
    `;
    body.appendChild(overlay);

    const ball = document.createElement('div');
    ball.className = `${PREFIX}ball`;
    ball.innerHTML = `<img src="${LOGO_URL}">`;
    body.appendChild(ball);

    const panel = document.createElement('div');
    panel.className = `${PREFIX}panel`;
    panel.innerHTML = `
        <div class="${PREFIX}header" id="${PREFIX}panel-header">
            <div class="${PREFIX}brand"><img src="${LOGO_URL}" width="20"><span class="${PREFIX}title">SCRIPTANDO</span></div>
            <div class="${PREFIX}controls">
                <button class="${PREFIX}ctrl-btn" id="${PREFIX}min-btn">—</button>
                <button class="${PREFIX}ctrl-btn" id="${PREFIX}close-btn">✕</button>
            </div>
        </div>
        <div class="${PREFIX}content">
            <div class="${PREFIX}main-btn" id="${PREFIX}btn-ia">🔐 Conectar Sistema</div>
            <div class="${PREFIX}main-btn" id="${PREFIX}btn-automacao">⚙️ Automação</div>
            
            <div class="${PREFIX}view-page" id="${PREFIX}subpage">
                <div class="${PREFIX}back-link" id="${PREFIX}back-btn">← Voltar</div>
                <h2 id="${PREFIX}page-title" style="font-weight:200; margin-bottom:15px; color:#fff; font-size:18px;"></h2>
                <div id="${PREFIX}page-content" style="flex:1;"></div>
            </div>
        </div>
        <div class="${PREFIX}footer"><div class="${PREFIX}footer-text">CREATED BY PAJÉ</div></div>
    `;
    body.appendChild(panel);

    const tutoOverlay = document.createElement('div');
    tutoOverlay.className = `${PREFIX}tuto-overlay`;
    body.appendChild(tutoOverlay);

    const tutoMask = document.createElement('div');
    tutoMask.className = `${PREFIX}tuto-mask`;
    body.appendChild(tutoMask);

    const tutoBalloon = document.createElement('div');
    tutoBalloon.className = `${PREFIX}tuto-balloon`;
    body.appendChild(tutoBalloon);

    // ============================================================
    // LÓGICA DE ARRASTAR (DRAG) - COM SUPORTE MOBILE
    // ============================================================

    function makeDraggable(el, handle = el) {
        let isDragging = false;
        let startX, startY, initialX, initialY;

        function startDrag(e) {
            if (e.target.tagName === 'BUTTON') return;
            isDragging = true;
            
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            
            startX = clientX;
            startY = clientY;
            initialX = el.offsetLeft;
            initialY = el.offsetTop;
            
            if (el.classList.contains(`${PREFIX}panel`)) {
                el.style.transform = 'none';
                el.style.margin = '0';
            }
            
            document.addEventListener('mousemove', onMouseMove);
            document.addEventListener('mouseup', onMouseUp);
            document.addEventListener('touchmove', onMouseMove);
            document.addEventListener('touchend', onMouseUp);
        }

        function onMouseMove(e) {
            if (!isDragging) return;
            
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            
            const dx = clientX - startX;
            const dy = clientY - startY;
            el.style.left = (initialX + dx) + 'px';
            el.style.top = (initialY + dy) + 'px';
        }

        function onMouseUp() {
            isDragging = false;
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            document.removeEventListener('touchmove', onMouseMove);
            document.removeEventListener('touchend', onMouseUp);
        }

        handle.addEventListener('mousedown', startDrag);
        handle.addEventListener('touchstart', startDrag);
    }

    makeDraggable(ball);
    makeDraggable(panel, document.getElementById(`${PREFIX}panel-header`));

    // ============================================================
    // LÓGICA DE CARREGAMENTO COM FRASES
    // ============================================================

    const phrases = ["Carregando Módulos...", "Limpando Cache...", "Injetando Scripts...", "Preparando Interface...", "Conectando ao Sistema...", "Finalizando..."];
    
    setTimeout(() => {
        document.getElementById(`${PREFIX}init-logo`).classList.add('visible');
        setTimeout(() => {
            document.getElementById(`${PREFIX}loader`).classList.add('visible');
            let progress = 0;
            let phraseIndex = 0;
            const statusEl = document.getElementById(`${PREFIX}status`);
            
            const interval = setInterval(() => {
                progress += 1;
                document.getElementById(`${PREFIX}progress`).style.width = progress + '%';
                
                if (progress % 15 === 0 && phraseIndex < phrases.length) {
                    statusEl.innerText = phrases[phraseIndex++];
                }

                if (progress >= 100) {
                    clearInterval(interval);
                    setTimeout(() => {
                        overlay.style.opacity = '0';
                        setTimeout(() => {
                            overlay.remove();
                            ball.classList.add('visible');
                            startTutorial();
                        }, 1000);
                    }, 500);
                }
            }, 50);
        }, 1500);
    }, 100);

    // ============================================================
    // TUTORIAL
    // ============================================================

    function startTutorial() {
        tutoOverlay.style.display = 'block';
        const ballRect = ball.getBoundingClientRect();
        tutoMask.style.display = 'block';
        tutoMask.style.top = `${ballRect.top - 8}px`;
        tutoMask.style.left = `${ballRect.left - 8}px`;
        tutoMask.style.width = `${ballRect.width + 16}px`;
        tutoMask.style.height = `${ballRect.height + 16}px`;

        tutoBalloon.innerText = "Clique na bolinha para abrir o painel principal.";
        tutoBalloon.style.top = `${ballRect.top + 75}px`;
        tutoBalloon.style.left = `${ballRect.left}px`;
        tutoBalloon.classList.add('visible');

        ball.style.zIndex = '10000010';
        const ballClick = () => {
            ball.style.zIndex = '9999998';
            ball.removeEventListener('click', ballClick);
            openPanel();
            continueTutorial();
        };
        ball.addEventListener('click', ballClick);
    }

    async function continueTutorial() {
        tutoBalloon.classList.remove('visible');
        const iaBtn = document.getElementById(`${PREFIX}btn-ia`);
        const rect = iaBtn.getBoundingClientRect();
        tutoMask.style.top = `${rect.top - 5}px`;
        tutoMask.style.left = `${rect.left - 5}px`;
        tutoMask.style.width = `${rect.width + 10}px`;
        tutoMask.style.height = `${rect.height + 10}px`;
        tutoBalloon.innerText = "Conecte-se ao sistema de IA para começar.";
        tutoBalloon.style.top = `${rect.top + 60}px`;
        tutoBalloon.style.left = `${rect.left + 50}px`;
        tutoBalloon.classList.add('visible');

        await new Promise(r => setTimeout(r, 3000));
        tutoOverlay.remove(); tutoMask.remove(); tutoBalloon.remove();
    }

    function openPanel() { ball.classList.add('hidden'); panel.classList.add('open'); }
    function closePanel() { panel.classList.remove('open'); ball.classList.remove('hidden'); }

    // ============================================================
    // EVENT LISTENERS
    // ============================================================

    document.getElementById(`${PREFIX}min-btn`).onclick = closePanel;
    document.getElementById(`${PREFIX}close-btn`).onclick = () => { 
        if(confirm("Deseja encerrar o SCRIPTANDO?")) { 
            panel.remove(); 
            ball.remove(); 
            style.remove(); 
            window.scriptando_loaded = false; 
        } 
    };

    // Botão Conectar Sistema
    document.getElementById(`${PREFIX}btn-ia`).onclick = async () => {
        const content = document.getElementById(`${PREFIX}page-content`);
        
        if (!puter.auth.isSignedIn()) {
            content.innerHTML = `
                <div class="${PREFIX}glass-container">
                    <span class="${PREFIX}glass-desc">Conecte-se ao sistema de IA para resolver questões automaticamente.</span>
                    <button class="${PREFIX}glass-btn" id="${PREFIX}btn-conectar">🔐 Conectar</button>
                </div>
            `;
            document.getElementById(`${PREFIX}btn-conectar`).onclick = gerenciarConexao;
        } else {
            content.innerHTML = `
                <div class="${PREFIX}glass-container">
                    <span class="${PREFIX}glass-desc">✅ Sistema conectado com sucesso!</span>
                    <button class="${PREFIX}glass-btn" id="${PREFIX}btn-desconectar">🔓 Desconectar</button>
                </div>
            `;
            document.getElementById(`${PREFIX}btn-desconectar`).onclick = gerenciarConexao;
        }
        showSubPage("Conectar Sistema");
    };

    // Botão Automação - Nova página
    document.getElementById(`${PREFIX}btn-automacao`).onclick = () => {
        const content = document.getElementById(`${PREFIX}page-content`);
        content.innerHTML = `
            <div class="${PREFIX}glass-container">
                <span class="${PREFIX}glass-desc">Resolva questões automaticamente com o sistema de IA.</span>
                <button class="${PREFIX}resolver-btn" id="${PREFIX}btn-resolver-perguntas">⚡ Resolver Perguntas</button>
            </div>
        `;
        document.getElementById(`${PREFIX}btn-resolver-perguntas`).onclick = executarResolucao;
        showSubPage("Automação");
    };

    document.getElementById(`${PREFIX}back-btn`).onclick = () => document.getElementById(`${PREFIX}subpage`).classList.remove('active');
    function showSubPage(title) { 
        document.getElementById(`${PREFIX}page-title`).innerText = title; 
        document.getElementById(`${PREFIX}subpage`).classList.add('active'); 
    }

    ball.addEventListener('click', () => { 
        if(!panel.classList.contains('open') && !tutoOverlay.parentNode) openPanel(); 
    });

    // ============================================================
    // INICIALIZAÇÃO
    // ============================================================

    carregarDependencias().then(() => {
        console.log("SCRIPTANDO V6 Refined - Sistema de IA carregado com sucesso.");
    }).catch(err => {
        console.error("Erro ao carregar sistema de IA:", err);
    });

})();
