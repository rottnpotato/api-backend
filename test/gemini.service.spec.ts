import { Test, TestingModule } from '@nestjs/testing';
import { GeminiService, ModerationProvider } from '../src/modules/gemini/gemini.service';
import { ConfigService } from '@nestjs/config';
import { HttpException } from '@nestjs/common';
import { HarmCategory, HarmBlockThreshold } from '@google/genai';

describe('GeminiService', () => {
  let service: GeminiService;
  let mockGenAI: any;
  let mockOpenAI: any;

  // Mocks
  const configServiceMock = {
    get: jest.fn((key) => {
      if (key === 'GEMINI_API_KEY') return 'fake-gemini-api-key';
      if (key === 'OPENAI_API_KEY') return 'fake-openai-api-key';
      return null;
    }),
  };

  beforeEach(async () => {
    // Reset mocks between tests
    mockGenAI = {
      models: {
        generateContent: jest.fn(),
      },
    };

    // Create mock for OpenAI
    mockOpenAI = {
      moderations: {
        create: jest.fn(),
      },
      chat: {
        completions: {
          create: jest.fn(),
        },
      },
    };

    // Create a mock for GoogleGenAI
    const mockGoogleGenAI = jest.fn().mockImplementation(() => mockGenAI);

    // Mock the GoogleGenAI module
    jest.mock('@google/genai', () => ({
      GoogleGenAI: mockGoogleGenAI,
    }));

    // Mock the OpenAI module
    jest.mock('openai', () => ({
      OpenAI: jest.fn().mockImplementation(() => mockOpenAI),
    }));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GeminiService,
        {
          provide: ConfigService,
          useValue: configServiceMock,
        },
      ],
    }).compile();

    service = module.get<GeminiService>(GeminiService);
    
    // Override the genAI and openai properties with our mocks
    Object.defineProperty(service, 'genAI', { value: mockGenAI });
    Object.defineProperty(service, 'openai', { value: mockOpenAI });
  });

  describe('checkPromptSafety with Gemini', () => {
    it('should return isSecure true for safe content', async () => {
      // Mock a successful response
      mockGenAI.models.generateContent.mockResolvedValueOnce({ text: 'This is safe content' });

      const result = await service.checkPromptSafety(
        'Hello world', 
        'gemini-2.0-flash', 
        ModerationProvider.GEMINI
      );

      expect(result.isSecure).toBe(true);
      expect(result.blockedCategories).toEqual([]);
      expect(result.moderationProvider).toBe(ModerationProvider.GEMINI);
      expect(mockGenAI.models.generateContent).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'gemini-2.0-flash',
          contents: 'Hello world',
          safetySettings: expect.any(Array),
        }),
      );
    });

    it('should return isSecure false for unsafe content', async () => {
      // Mock a safety error
      const safetyError = new Error('Content blocked due to safety settings: HARM_CATEGORY_HARASSMENT');
      mockGenAI.models.generateContent.mockRejectedValueOnce(safetyError);

      const result = await service.checkPromptSafety(
        'Unsafe content', 
        'gemini-2.0-flash', 
        ModerationProvider.GEMINI
      );

      expect(result.isSecure).toBe(false);
      expect(result.blockedCategories.length).toBeGreaterThan(0);
      expect(result.blockedCategories).toContain('Harassment');
      expect(result.errorMessage).toContain('Content was blocked due to safety concerns');
      expect(result.moderationProvider).toBe(ModerationProvider.GEMINI);
    });

    it('should handle custom safety settings', async () => {
      // Mock a successful response
      mockGenAI.models.generateContent.mockResolvedValueOnce({ text: 'This is safe content' });

      const customSettings = [
        {
          category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
          threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
        },
      ];

      await service.checkPromptSafety(
        'Hello world', 
        'gemini-2.0-flash', 
        ModerationProvider.GEMINI, 
        customSettings
      );

      expect(mockGenAI.models.generateContent).toHaveBeenCalledWith(
        expect.objectContaining({
          safetySettings: customSettings,
        }),
      );
    });
  });

  describe('checkPromptSafety with OpenAI', () => {
    it('should return isSecure true for safe text content', async () => {
      // Mock a successful response for text moderation
      mockOpenAI.moderations.create.mockResolvedValueOnce({
        results: [
          {
            flagged: false,
            categories: {
              sexual: false,
              hate: false,
              harassment: false,
              'self-harm': false,
              'sexual/minors': false,
              'hate/threatening': false,
              'violence/graphic': false,
              'self-harm/intent': false,
              'self-harm/instructions': false,
              'harassment/threatening': false,
              violence: false,
            },
            category_scores: {
              sexual: 0.01,
              hate: 0.01,
              harassment: 0.01,
              'self-harm': 0.01,
              'sexual/minors': 0.01,
              'hate/threatening': 0.01,
              'violence/graphic': 0.01,
              'self-harm/intent': 0.01,
              'self-harm/instructions': 0.01,
              'harassment/threatening': 0.01,
              violence: 0.01,
            },
          },
        ],
      });

      const result = await service.checkPromptSafety(
        'Hello world', 
        'gemini-2.0-flash', 
        ModerationProvider.OPENAI
      );

      expect(result.isSecure).toBe(true);
      expect(result.blockedCategories).toEqual([]);
      expect(result.moderationProvider).toBe(ModerationProvider.OPENAI);
      expect(mockOpenAI.moderations.create).toHaveBeenCalledWith({
        input: 'Hello world',
      });
    });

    it('should return isSecure false for unsafe text content', async () => {
      // Mock a response with flagged content
      mockOpenAI.moderations.create.mockResolvedValueOnce({
        results: [
          {
            flagged: true,
            categories: {
              sexual: false,
              hate: true,
              harassment: true,
              'self-harm': false,
              'sexual/minors': false,
              'hate/threatening': false,
              'violence/graphic': false,
              'self-harm/intent': false,
              'self-harm/instructions': false,
              'harassment/threatening': false,
              violence: false,
            },
            category_scores: {
              sexual: 0.01,
              hate: 0.9,
              harassment: 0.8,
              'self-harm': 0.01,
              'sexual/minors': 0.01,
              'hate/threatening': 0.01,
              'violence/graphic': 0.01,
              'self-harm/intent': 0.01,
              'self-harm/instructions': 0.01,
              'harassment/threatening': 0.01,
              violence: 0.01,
            },
          },
        ],
      });

      const result = await service.checkPromptSafety(
        'Some hateful content', 
        'gemini-2.0-flash', 
        ModerationProvider.OPENAI
      );

      expect(result.isSecure).toBe(false);
      expect(result.blockedCategories.length).toBeGreaterThan(0);
      expect(result.blockedCategories).toContain('Hate');
      expect(result.blockedCategories).toContain('Harassment');
      expect(result.errorMessage).toContain('flagged by OpenAI moderation');
      expect(result.moderationProvider).toBe(ModerationProvider.OPENAI);
    });

    it('should handle image moderation with OpenAI', async () => {
      // Mock successful text moderation
      mockOpenAI.moderations.create.mockResolvedValueOnce({
        results: [
          {
            flagged: false,
            categories: {
              sexual: false,
              hate: false,
              harassment: false,
              'self-harm': false,
              'sexual/minors': false,
              'hate/threatening': false,
              'violence/graphic': false,
              'self-harm/intent': false,
              'self-harm/instructions': false,
              'harassment/threatening': false,
              violence: false,
            },
            category_scores: {
              sexual: 0.01,
              hate: 0.01,
              harassment: 0.01,
              'self-harm': 0.01,
              'sexual/minors': 0.01,
              'hate/threatening': 0.01,
              'violence/graphic': 0.01,
              'self-harm/intent': 0.01,
              'self-harm/instructions': 0.01,
              'harassment/threatening': 0.01,
              violence: 0.01,
            },
          },
        ],
      });

      // Mock image moderation with unsafe result
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: 'UNSAFE: Violence, Gore',
            },
          },
        ],
      });

      // Test with both text and image content
      const result = await service.checkPromptSafety(
        [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Analyze this image:' },
              { type: 'image_url', image_url: { url: 'data:image/png;base64,FAKEDATA' } },
            ],
          },
        ],
        'gemini-2.0-flash',
        ModerationProvider.OPENAI
      );

      expect(result.isSecure).toBe(false);
      expect(result.blockedCategories).toContain('Violence');
      expect(result.blockedCategories).toContain('Gore');
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalled();
    });

    it('should handle safe image moderation', async () => {
      // Mock successful text moderation
      mockOpenAI.moderations.create.mockResolvedValueOnce({
        results: [
          {
            flagged: false,
            categories: { /* All false */ },
            category_scores: { /* All low scores */ },
          },
        ],
      });

      // Mock image moderation with safe result
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: 'SAFE',
            },
          },
        ],
      });

      // Test with both text and image content
      const result = await service.checkPromptSafety(
        [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Check this safe image:' },
              { type: 'image_url', image_url: { url: 'https://example.com/safe-image.jpg' } },
            ],
          },
        ],
        'gemini-2.0-flash',
        ModerationProvider.OPENAI
      );

      expect(result.isSecure).toBe(true);
      expect(result.blockedCategories).toEqual([]);
      expect(mockOpenAI.chat.completions.create).toHaveBeenCalled();
    });
  });

  describe('generateContent', () => {
    it('should check prompt safety with specified provider before generating content', async () => {
      // Mock methods
      const checkPromptSafetySpy = jest.spyOn(service, 'checkPromptSafety').mockResolvedValueOnce({
        isSecure: true,
        blockedCategories: [],
        moderationProvider: ModerationProvider.OPENAI,
      });

      mockGenAI.models.generateContent.mockResolvedValueOnce({
        text: 'Generated content',
        usageMetadata: {},
      });

      const payload = {
        model: 'gemini-2.0-flash',
        messages: [{ role: 'user', content: 'Hello world' }],
        moderationProvider: ModerationProvider.OPENAI,
      };

      await service.generateContent(payload, 'https://example.com', 'Test', Date.now(), 10);

      expect(checkPromptSafetySpy).toHaveBeenCalledWith(
        payload.messages,
        'gemini-2.0-flash',
        ModerationProvider.OPENAI
      );
    });

    it('should throw an exception for unsafe content with provider info', async () => {
      // Mock unsafe content
      jest.spyOn(service, 'checkPromptSafety').mockResolvedValueOnce({
        isSecure: false,
        blockedCategories: ['Hate Speech'],
        errorMessage: 'Content was blocked due to safety concerns',
        moderationProvider: ModerationProvider.OPENAI,
      });

      const payload = {
        model: 'gemini-2.0-flash',
        messages: [{ role: 'user', content: 'Unsafe content' }],
        moderationProvider: ModerationProvider.OPENAI,
      };

      await expect(
        service.generateContent(payload, 'https://example.com', 'Test', Date.now(), 10)
      ).rejects.toThrow(HttpException);

      // Try to catch the exception to inspect its contents
      try {
        await service.generateContent(payload, 'https://example.com', 'Test', Date.now(), 10);
      } catch (error) {
        expect(error.response).toHaveProperty('moderationProvider', ModerationProvider.OPENAI);
      }
    });
  });
}); 