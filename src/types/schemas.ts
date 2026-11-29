import { z } from 'zod';

/**



 * @file Shared Zod Schemas (API Contracts)



 * Used for both runtime validation and type inference.



 */

// --- Base Models ---

export const ReadingProgressSchema = z.object({
  lastPage: z.number().int().min(0),

  totalPages: z.number().int().min(1),

  zoomLevel: z.number().optional().default(1.0),

  readStatus: z.enum(['UNREAD', 'READING', 'COMPLETED']).optional(),

  timeDelta: z.number().int().min(0).optional(),

  totalTimeSpent: z.number().int().optional(),

  lastReadAt: z.string().or(z.date()).nullable().optional(),
});

export const ComicDTOSchema = z.object({
  id: z.string().cuid(),

  title: z.string(),

  author: z.string().nullable().optional(),

  coverUrl: z.string().nullable().optional(),

  pageCount: z.number().int(),

  year: z.number().int().nullable().optional(),

  series: z.string().nullable().optional(),

  isFavorite: z.boolean().default(false),

  rating: z.number().int().min(0).max(10).default(0),

  syncStatus: z.enum(['LOCAL', 'PENDING', 'SYNCED', 'ERROR']).default('LOCAL'),

  filehash: z.string().optional(),

  sizeBytes: z.number().int().optional(),

  progress: ReadingProgressSchema.nullable().optional(),

  addedAt: z.string().or(z.date()),
});

// --- Request Payloads ---

export const UpdateProgressRequestSchema = ReadingProgressSchema;

export const UpdateComicRequestSchema = z.object({
  title: z.string().min(1).max(255).optional(),

  series: z.string().max(255).optional().nullable(),

  issue: z

    .union([
      z.number().int(),

      z

        .string()

        .regex(/^\d+$/)

        .transform((val) => parseInt(val)),
    ])

    .optional()

    .nullable(),

  year: z

    .union([
      z.number().int(),

      z

        .string()

        .regex(/^\d+$/)

        .transform((val) => parseInt(val)),
    ])

    .optional()

    .nullable(),

  rating: z.number().int().min(0).max(10).optional(),

  tags: z

    .union([z.string(), z.array(z.string())])

    .optional()

    .nullable(),

  coverUrl: z
    .string()
    .refine((v) => !v.startsWith('blob:'), 'blob: URLs are not persistent')
    .optional()
    .nullable(),

  comicVineId: z.string().optional().nullable(),

  pageCount: z.number().int().min(0).optional(),

  sizeBytes: z.number().int().min(0).optional(),
});

export const CollectionSchema = z.object({
  name: z.string().min(1, 'Collection name is required').max(50),

  description: z.string().max(200).optional(),
});

export const CollectionUpdateSchema = z.object({
  name: z.string().min(1, 'Collection name is required').max(50).optional(),

  description: z.string().max(200).optional(),
});

export const InviteSchema = z.object({
  email: z.string().email('Invalid email address'),
});

export const SendMessageSchema = z.object({
  message: z.string().min(1, 'Message is required').max(1000, 'Message is too long'),
});

export const FriendRequestCreateSchema = z.object({
  receiverId: z.string().min(1, 'receiverId is required'),
});

export const FriendRequestActionSchema = z.object({
  action: z.enum(['ACCEPT', 'DECLINE'], { message: 'Invalid action' }),
});

export const ReactToActivitySchema = z.object({
  activityId: z.string().min(1, 'activityId is required'),

  reactionType: z.enum(['FIRE', 'HEART', 'LIKE', 'TROPHY'], { message: 'Invalid reaction type' }),
});

export const PostCommentSchema = z.object({
  message: z.string().trim().min(1, 'Message content is required').max(500, 'Comment is too long'),
});

export const UploadSchema = z.object({
  filehash: z.string().length(64),

  extension: z.enum(['cbz', 'cbr']),
});

export const LibraryCreateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(255),
  filehash: z.string().length(64, 'Invalid file hash'),
  pageCount: z.number().int().min(1).max(10000),
  coverUrl: z
    .string()
    .max(2_000_000)
    .refine((v) => !v.startsWith('blob:'), 'blob: URLs are not persistent')
    .optional()
    .nullable(),
  sizeBytes: z.number().int().min(0).max(2_147_483_648).optional(),
});

export const BookmarkCreateSchema = z.object({
  comicId: z.string().min(1, 'comicId is required'),
  pageNumber: z.number().int().min(0, 'pageNumber must be >= 0'),
  label: z.string().max(255).optional().nullable(),
});

export const BookmarkUpdateSchema = z.object({
  id: z.string().min(1, 'Bookmark id is required'),
  label: z.string().max(255).optional().nullable(),
});

export const BackupImportSchema = z.object({
  version: z.number().int().optional(),
  backupDate: z.string().optional(),
  settings: z
    .object({
      defaultReadingMode: z.enum(['single-page', 'single-vertical', 'dual-spread', 'manga-rtl']).optional(),
      theme: z.enum(['dark', 'light', 'sepia']).optional(),
    })
    .optional(),
  streaks: z
    .object({
      readingStreak: z.number().int().min(0).max(100_000).optional(),
      lastReadDate: z.string().nullable().optional(),
    })
    .optional(),
  comicsData: z
    .array(
      z.object({
        filehash: z.string().length(64),
        title: z.string().max(255).optional().nullable(),
        series: z.string().max(255).optional().nullable(),
        issue: z.number().int().optional().nullable(),
        year: z.number().int().min(1800).max(2200).optional().nullable(),
        isFavorite: z.boolean().optional(),
        rating: z.number().int().min(0).max(10).optional(),
        tags: z.string().max(2000).optional().nullable(),
        metadata: z
          .unknown()
          .refine(
            (v) => v === undefined || v === null || JSON.stringify(v).length <= 65_536,
            'metadata is too large (max 64KB)',
          )
          .optional(),
        progress: z
          .object({
            lastPage: z.number().int().min(0).max(10_000),
            totalPages: z.number().int().min(1).max(10_000),
            zoomLevel: z.number().min(0.1).max(10).optional(),
            readStatus: z.enum(['UNREAD', 'READING', 'COMPLETED']).optional(),
            totalTimeSpent: z.number().int().min(0).max(10_000_000).optional(),
            lastReadAt: z.string().nullable().optional(),
          })
          .optional()
          .nullable(),
        bookmarks: z
          .array(
            z.object({
              pageNumber: z.number().int().min(0).max(10_000),
              label: z.string().max(255).optional().nullable(),
              note: z.string().max(2000).optional().nullable(),
            }),
          )
          .max(500)
          .optional(),
      }),
    )
    .max(1000)
    .optional(),
});

export const ProfileUpdateSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(50).optional(),

  image: z

    .string()

    .refine(
      (val) => {
        if (val === '') return true;

        // Accept base64 data URIs (from file upload)

        if (val.startsWith('data:image/')) return true;

        // Accept http/https URLs

        try {
          const parsed = new URL(val);

          return ['https:', 'http:'].includes(parsed.protocol);
        } catch {
          return false;
        }
      },

      { message: 'Must be a valid image URL or base64 data URI' },
    )

    .optional(),

  defaultReadingMode: z

    .enum(['single-page', 'single-vertical', 'dual-spread', 'manga-rtl'])

    .optional(),

  theme: z.enum(['dark', 'light', 'sepia']).optional(),
});

// --- Response DTOs ---

export const PaginatedLibraryResponseSchema = z.object({
  data: z.array(ComicDTOSchema),

  pagination: z.object({
    page: z.number(),

    limit: z.number(),

    total: z.number(),

    totalPages: z.number(),
  }),
});

// --- Inferred Types ---

export type ReadingProgressDTO = z.infer<typeof ReadingProgressSchema>;

export type ComicDTO = z.infer<typeof ComicDTOSchema>;

export type PaginatedLibraryResponseDTO = z.infer<typeof PaginatedLibraryResponseSchema>;
