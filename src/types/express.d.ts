import type { JwtPayload } from '../utils/jwt';

declare global {
    namespace Express {
        interface Request {
            user?: any;
            deductCredits?: (description: string, metadata?: Record<string, any>) => Promise<{
                remainingCredits: number;
                deducted: number;
            }>;
        }
    }
}

export { };
