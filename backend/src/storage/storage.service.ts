import {BadRequestException, Injectable, InternalServerErrorException, Logger, UnsupportedMediaTypeException} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {createClient, SupabaseClient} from '@supabase/supabase-js';
import sharp from 'sharp';

/** Largest side, in pixels, of a stored menu photo. Big enough for the item
 * detail view on a large phone at 3x, far smaller than a camera original. */
const MAX_DIMENSION = 1200;
const MAX_BYTES = 5 * 1024 * 1024; // 5MB, also enforced by the upload interceptor
/** Refuse images that decode to more than this many pixels (about 7000x7000),
 * so a small file can't expand into gigabytes of memory. */
const MAX_INPUT_PIXELS = 50_000_000;
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp']);

@Injectable()
export class StorageService {
    private readonly client: SupabaseClient;
    private readonly bucket: string;
    private readonly logger = new Logger(StorageService.name);

    constructor(private readonly config: ConfigService) {
        // service_role key — server-side only, never sent to the frontend
        // (section 11: photo uploads go through Supabase Storage, not
        // base64-in-database, but still through NestJS as the single gatekeeper
        // rather than the browser uploading directly with its own credentials).
        this.client = createClient(
            config.getOrThrow('SUPABASE_URL'),
            config.getOrThrow('SUPABASE_SERVICE_ROLE_KEY'),
        );
        this.bucket = config.get('SUPABASE_STORAGE_BUCKET') ?? 'menu-photos';
    }

    /**
     * Checks the file by decoding it (not by the type the browser claims),
     * then stores a resized WebP copy:
     * - guests download a few hundred KB instead of a multi-megabyte original,
     * - EXIF data such as GPS location is dropped,
     * - the stored name and type come from us, never from the uploaded filename.
     */
    async uploadImage(venueId: string, file: Express.Multer.File): Promise<string> {
        if (file.size > MAX_BYTES) throw new BadRequestException('Image too large (max 5MB).');
        const output = await this.normalize(file.buffer);
        const path = `${venueId}/${crypto.randomUUID()}.webp`;

        const {error} = await this.client.storage
            .from(this.bucket)
            .upload(path, output, {contentType: 'image/webp', upsert: false, cacheControl: '31536000'});

        if (error) {
            this.logger.error(`Photo upload failed: ${error.message}`);
            throw new InternalServerErrorException('Could not save the photo. Try again in a moment.');
        }

        const {data} = this.client.storage.from(this.bucket).getPublicUrl(path);
        return data.publicUrl;
    }

    private async normalize(input: Buffer): Promise<Buffer> {
        let format: string | undefined;
        try {
            format = (await sharp(input, {limitInputPixels: MAX_INPUT_PIXELS}).metadata()).format;
        } catch {
            throw new UnsupportedMediaTypeException('This file is not an image we can read. Use a JPEG, PNG or WebP photo.');
        }
        if (!format || !ACCEPTED_FORMATS.has(format)) {
            throw new UnsupportedMediaTypeException('Use a JPEG, PNG or WebP photo. On iPhone, HEIC photos can be exported as JPEG.');
        }
        try {
            return await sharp(input, {limitInputPixels: MAX_INPUT_PIXELS})
                .rotate() // apply the camera's orientation before EXIF is dropped
                .resize({width: MAX_DIMENSION, height: MAX_DIMENSION, fit: 'inside', withoutEnlargement: true})
                .webp({quality: 82})
                .toBuffer();
        } catch {
            throw new BadRequestException('This image could not be processed. Try a different photo.');
        }
    }
}
