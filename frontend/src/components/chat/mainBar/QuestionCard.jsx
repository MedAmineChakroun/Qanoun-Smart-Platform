import React from 'react';
import { Card, CardDescription, CardHeader } from '@/components/ui/card.jsx';

export function QuestionCard({ questionText, icon, onClickCard }) {
  return (
    <button
      type="button"
      className="h-full w-full"
      onClick={() => onClickCard(questionText)}
    >
      <Card className="h-full w-full hover:bg-zinc-100 ring-1 ring-zinc-300">
        <CardHeader className="p-4 flex flex-row items-center gap-3 space-y-0">
          <div>{icon}</div>
          <CardDescription dir="auto" className="text-start">
            {questionText}
          </CardDescription>
        </CardHeader>
      </Card>
    </button>
  );
}
