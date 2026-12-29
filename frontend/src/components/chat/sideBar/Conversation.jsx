/* eslint-disable prefer-destructuring */
import React from 'react';
import { IconBrandWechat, IconDotsVertical } from '@tabler/icons-react';
import { Trash2Icon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.jsx';

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

import { Button } from '@/components/ui/button.jsx';
import { useChat } from '@/context/chatContext.jsx';

const Conversation = ({ conversation }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { deleteChat } = useChat();
  const title = conversation?.messages?.[0]?.message ?? '';

  const handleDelete = () => {
    setTimeout(() => {
      navigate('/chat');
    }, 0);
    deleteChat(conversation.id);
  };
  const navigateToChat = () => {
    navigate(`/chat/${conversation.id}`);
  };
  return (
    <div
      role="button"
      tabIndex={0}
      className="border rounded flex flex-row text-start w-full"
      onClick={navigateToChat}
      onKeyDown={(event) =>
        event.key === 'Enter' &&
        event.target === event.currentTarget &&
        navigateToChat()
      }
    >
      <div className="flex justify-between items-center overflow-hidden cursor-pointer mx-2 hover:bg-zinc-300 rounded-md w-full">
        <div className="flex flex-row items-center ">
          <IconBrandWechat className="w-5 h-5 mr-2 " />
          <p
            dir="auto"
            className="text-[12px] font-semibold flex-1 truncate max-w-52"
          >
            {title}
          </p>
        </div>
        <div className="flex flex-grow" />
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild className="p-0">
                    <Button
                      variant="outline p-0"
                      className="focus-visible:ring-0 focus-visible:ring-ring"
                    >
                      <IconDotsVertical className="w-5 h-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-full cursor-pointer left-1">
                    <DropdownMenuItem
                      onSelect={handleDelete}
                      onClick={(event) => event.stopPropagation()}
                      className="w-full text-red-600 flex flex-row justify-start p-2 gap-4 focus:cursor-pointer"
                    >
                      <Trash2Icon className="w-5 h-5 cursor-pointer" />
                      {t('chat.deleteChat')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <p>{t('chat.options')}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  );
};

export default Conversation;
