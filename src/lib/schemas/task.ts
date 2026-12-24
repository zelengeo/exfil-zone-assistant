import { z } from 'zod';

// Task reward schema
export const taskRewardSchema = z.object({
    type: z.enum(['money', 'reputation', 'experience', 'item']),
    quantity: z.number().int().positive(),
    corpId: z.string().optional(), // For reputation rewards
    item_name: z.string().optional(), // Display name, including rewards outside the item catalogue
    item_id: z.string().optional(), // Published catalogue id, never a backend goods id
    gameId: z.string().optional(), // Preserve the backend identity of rewards without a catalogue entry
});

// Task type enum
export const taskTypeSchema = z.enum([
    'reach',
    'extract',
    'retrieve',
    'eliminate',
    'submit',
    'mark',
    'place',
    'photo',
    'signal',
    // Bench work for Anna rather than a field objective. Arrived with the 227-task extraction.
    'gunsmith',
]);

// Task video guide schema
export const taskVideoGuideSchema = z.object({
    author: z.string(),
    ytId: z.string(),
    startTs: z.number().int().nonnegative().optional(),
    endTs: z.number().int().nonnegative().optional(),
});

// Task map enum
export const taskMapSchema = z.enum([
    'suburb',
    'resort',
    'dam',
    'metro',
    // The fifth map, added by the 227-task extraction.
    'smuggling',
    'any',
]);

// Main task schema
export const taskSchema = z.object({
    id: z.string(),
    name: z.string(),
    gameId: z.string(),
    description: z.string(),
    objectives: z.array(z.string()),
    // Same positions as objectives and the player's saved ticks. Absent for single-count and legacy tasks.
    objectiveTotals: z.array(z.number().int().positive()).optional(),
    corpId: z.string(),
    type: z.array(taskTypeSchema),
    map: z.array(taskMapSchema),
    reward: z.array(taskRewardSchema),
    preReward: z.array(taskRewardSchema),
    requiredTasks: z.array(z.string()),
    requiredPlayerLevel: z.number().int().nonnegative(),
    requiredTrust: z.number().int().nonnegative(),
    tips: z.string(),
    videoGuides: z.array(taskVideoGuideSchema),
    order: z.number().int().positive(),
}).refine(task => !task.objectiveTotals || task.objectiveTotals.length === task.objectives.length, {
    path: ['objectiveTotals'],
    message: 'Expected one total per objective',
});

// Tasks database schema
export const tasksDatabaseSchema = z.record(z.string(), taskSchema);

// Task status enum
export const taskStatusSchema = z.enum(['completed', 'active', 'locked']);

// User progress schema
export const userProgressSchema = z.object({
    tasks: z.record(z.string(), taskStatusSchema),
});

// Type exports
export type ITask = z.infer<typeof taskSchema>;
export type TaskReward = z.infer<typeof taskRewardSchema>;
export type TaskType = z.infer<typeof taskTypeSchema>;
export type TaskVideoGuide = z.infer<typeof taskVideoGuideSchema>;
export type TaskMap = z.infer<typeof taskMapSchema>;
export type TasksDatabase = z.infer<typeof tasksDatabaseSchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type UserProgress = z.infer<typeof userProgressSchema>;
