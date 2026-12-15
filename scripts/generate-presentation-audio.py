import asyncio
from pathlib import Path
import edge_tts

VOICE = "pt-BR-FranciscaNeural"
RATE = "-3%"

OUTPUT_DIR = Path(__file__).resolve().parent.parent / "public" / "audio" / "apresentacao"

SLIDE_SCRIPTS = {
    1: (
        "Bem-vindos ao Pet Flow! Mais tempo cuidando dos cães, e menos tempo em planilhas. "
        "Esta plataforma completa foi preparada especialmente para as unidades Happy Dog Paulo Franco "
        "e Happy Doguinhos Camândulas, conectando tutores, pátio, banho e gestão financeira em um único lugar. "
        "Com experiência acolhedora no tema Sépia, o sistema funciona de forma leve em celulares, tablets ou televisões, "
        "e ainda conta com a assistente virtual Nescau para apoiar toda a equipe e as famílias."
    ),
    2: (
        "No Portal do Tutor, tudo o que a família precisa acompanhar fica organizado na palma da mão, "
        "sem mensagens perdidas. Com apenas um toque em Estou indo buscar ou Cheguei na Portaria, "
        "o G P S confirma a chegada apenas no instante da retirada, sem rastreamento de trajeto, "
        "respeitando integralmente a L G P D. "
        "O tutor também acompanha o diário do cão com refeições e foto do dia, "
        "assina contratos digitais com registro de data e endereço I P, "
        "consulta fichas de hotel e tira dúvidas com a assistente Nescau."
    ),
    3: (
        "No pátio e no banho, toda a operação trabalha em perfeita sintonia. "
        "O Modo T V exibe em tempo real as chegadas na portaria e as chamadas entre o banho e a recepção, "
        "com confirmação rápida na tela. "
        "Já o check-in estruturado registra até dois medicamentos com horários e anexo de receita veterinária, "
        "alimenta os alertas de alimentação e medicação para a equipe, "
        "e exige a conferência obrigatória dos pertences no check-out."
    ),
    4: (
        "Para a gestão, o financeiro e a contabilidade funcionam com regras claras e automatizadas. "
        "O Pet Flow calcula mensalidades por frequência semanal com desconto automático para irmãos, "
        "aplica a regra justa de tolerância e taxa de atraso após o fechamento da filial, "
        "integra vendas da loja ao extrato do tutor e gera o Livro-Caixa contábil pronto para exportar em C S V e P D F. "
        "O módulo também inclui gestão de recursos humanos, holerites individuais e isolamento rigoroso por filial."
    ),
    5: (
        "A implantação do Pet Flow é rápida, leve e sem servidor local. "
        "O sistema roda direto no navegador dos celulares e tablets da equipe, "
        "e em qualquer televisão comum usando apenas um aparelho T V Stick. "
        "Nossa equipe cuida da migração assistida das planilhas atuais de tutores, cães e vacinas, "
        "e o ambiente Happy Dog Homolog já está pronto agora mesmo para você testar com os dados das duas unidades."
    ),
}


async def generate_all() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for slide_num, text in SLIDE_SCRIPTS.items():
        output_path = OUTPUT_DIR / f"slide-{slide_num}.mp3"
        communicate = edge_tts.Communicate(text=text, voice=VOICE, rate=RATE)
        await communicate.save(str(output_path))
        size_kb = output_path.stat().st_size / 1024
        print(f"Gerado: {output_path.name} ({size_kb:.1f} KB)")
        if size_kb <= 20:
            raise RuntimeError(f"Arquivo {output_path.name} ficou menor que 20 KB ({size_kb:.1f} KB).")


if __name__ == "__main__":
    asyncio.run(generate_all())
