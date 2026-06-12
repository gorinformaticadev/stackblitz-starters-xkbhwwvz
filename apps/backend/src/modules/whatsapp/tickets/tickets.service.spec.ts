import { WhatsappTicketService } from './tickets.service';

describe('WhatsappTicketService', () => {
  const createService = () => {
    const prisma = {
      whatsAppTicket: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      conversation: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    } as any;

    const service = new WhatsappTicketService(
      {} as any,
      prisma,
      {} as any,
      {
        getProfilePicture: jest.fn().mockResolvedValue(null),
        enqueueAvatarRefresh: jest.fn(),
      } as any,
      {} as any,
      {} as any,
    );

    jest.spyOn(service as any, 'findWhatsappContactsByIds').mockResolvedValue([]);
    jest.spyOn(service as any, 'findLegacyContactsByPhones').mockResolvedValue([]);

    return { service, prisma };
  };

  it('uses scalar relation filter with conversation.is for pending tab', async () => {
    const { service, prisma } = createService();

    await service.findAll('tenant-1', { tab: 'pendentes' });

    expect(prisma.whatsAppTicket.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: 'tenant-1',
          status: { in: ['PENDENTE', 'BOT', 'AGUARDANDO_SETOR'] },
          conversation: {
            is: {
              OR: [{ altJid: null }, { altJid: { not: { endsWith: '@g.us' } } }],
            },
          },
        }),
      }),
    );
  });

  it('does not require included conversation rows to return ticket list', async () => {
    const { service, prisma } = createService();
    prisma.whatsAppTicket.findMany.mockResolvedValueOnce([
      {
        id: 'ticket-1',
        tenantId: 'tenant-1',
        conversationId: 'conversation-missing',
        contactId: null,
        contactPhone: '5511999999999',
        contactName: 'Contato',
        unreadCount: 0,
        status: 'FINALIZADO',
        tags: [],
        assignments: [],
        lastInteractionAt: new Date('2026-06-08T12:00:00.000Z'),
      },
    ]);

    const result = await service.findAll('tenant-1', { tab: 'resolvidos' }, 'user-1');

    expect(prisma.conversation.findMany).toHaveBeenCalledWith({
      where: {
        tenantId: 'tenant-1',
        id: { in: ['conversation-missing'] },
      },
    });
    expect(result).toEqual([
      expect.objectContaining({
        id: 'ticket-1',
        conversation: null,
      }),
    ]);
  });
});
