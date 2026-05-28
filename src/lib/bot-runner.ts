// 봇 입론/반박 생성 러너.
//
// 매칭 시점에 호출되며, 봇 슬롯 개수만큼 병렬로 LLM 을 호출해 입론을 생성하고
// Submission 레코드를 만든다.

import { prisma } from "@/lib/prisma";
import { PERSONAS } from "@/lib/ai/personas";
import { chat } from "@/lib/ai/provider";

const STANCES = ["찬성", "반대"] as const;
type Stance = (typeof STANCES)[number];

interface BuildArgsBase {
  topicTitle: string;
}

function buildOpeningPrompt({ topicTitle }: BuildArgsBase, stance: Stance) {
  return `주제: "${topicTitle}"
네 입장: ${stance}

위 주제에 대해 60초 안에 말할 입론을 작성해줘. 200~400자 내외, 자연스러운 대화체로.
글 안에서 본인이 어느 입장인지 명확히 드러나야 함.`;
}

function buildRebuttalPrompt(
  { topicTitle }: BuildArgsBase,
  opponentText: string,
) {
  return `주제: "${topicTitle}"

상대의 입론은 다음과 같음:
"""
${opponentText}
"""

이 상대의 주장을 60초 안에 반박해. 200~400자, 자연스러운 대화체.
무조건 반대만 하지 말고, 상대 논리의 약한 부분을 짚어서 흔들 것.`;
}

export interface BotSubmissionInput {
  topicId: string;
  personaIndex: number;
}

export interface CreatedBotSubmission {
  submissionId: string;
  personaIndex: number;
  personaName: string;
}

/**
 * 한 봇 슬롯에 대해 새 입론을 생성하고 DB 에 저장한다.
 */
export async function createBotOpeningSubmission(
  input: BotSubmissionInput,
): Promise<CreatedBotSubmission> {
  const persona = PERSONAS[input.personaIndex];
  if (!persona) {
    throw new Error(`Invalid personaIndex: ${input.personaIndex}`);
  }

  const topic = await prisma.topic.findUnique({
    where: { id: input.topicId },
    select: { id: true, title: true },
  });
  if (!topic) throw new Error(`Topic not found: ${input.topicId}`);

  const bot = await prisma.bot.findUnique({
    where: { personaName: persona.personaName },
    select: { id: true },
  });
  if (!bot) {
    throw new Error(
      `Bot '${persona.personaName}' 이 DB 에 없습니다. pnpm db:seed 를 먼저 실행하세요.`,
    );
  }

  const stance = STANCES[Math.floor(Math.random() * STANCES.length)];

  const res = await chat(persona.modelKey, {
    system: persona.systemPrompt,
    messages: [
      { role: "user", content: buildOpeningPrompt({ topicTitle: topic.title }, stance) },
    ],
    maxTokens: 500,
  });

  const text = (res.text ?? "").trim().slice(0, 500); // 길이 안전장치

  const submission = await prisma.submission.create({
    data: {
      topicId: topic.id,
      authorType: "BOT",
      botId: bot.id,
      content: text,
      toneCheckPassed: true, // 봇은 사전에 톤 검증 프롬프트로 통제
    },
    select: { id: true },
  });

  return {
    submissionId: submission.id,
    personaIndex: input.personaIndex,
    personaName: persona.personaName,
  };
}

export interface BotRebuttalInput {
  topicId: string;
  matchId: string;
  side: "BLUE" | "RED";
  personaIndex: number;
  opponentSubmissionText: string;
}

/**
 * 한 매치 안에서 봇이 상대의 입론에 대한 반박을 생성하고, Match 레코드의 blueRebuttal/redRebuttal 에 저장.
 */
export async function createBotRebuttal(input: BotRebuttalInput): Promise<void> {
  const persona = PERSONAS[input.personaIndex];
  if (!persona) throw new Error(`Invalid personaIndex: ${input.personaIndex}`);

  const topic = await prisma.topic.findUnique({
    where: { id: input.topicId },
    select: { title: true },
  });
  if (!topic) throw new Error(`Topic not found: ${input.topicId}`);

  const res = await chat(persona.modelKey, {
    system: persona.systemPrompt,
    messages: [
      {
        role: "user",
        content: buildRebuttalPrompt(
          { topicTitle: topic.title },
          input.opponentSubmissionText,
        ),
      },
    ],
    maxTokens: 500,
  });

  const text = (res.text ?? "").trim().slice(0, 500);

  await prisma.match.update({
    where: { id: input.matchId },
    data: input.side === "BLUE" ? { blueRebuttal: text } : { redRebuttal: text },
  });
}
