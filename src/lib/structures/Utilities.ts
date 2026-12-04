import { Client, GuildTextBasedChannel } from 'discord.js';
import crypto from 'crypto';
import DiscordClient from '../../core/Bot';


export class Utilities {
    private bot: DiscordClient;
    private client: Client;
    private colors: { [key: string]: { hex: string; int?: number }} = {
        red: { hex: '#ff4040' },
        yellow: { hex: '#ffdc3e' },
        green: { hex: '#66ff6b' },
        blue: { hex: '#1d69ff' },
        lotus: { hex: '#ffe4a8' }
    };

    constructor(client: Client) {
        this.client = client;
        for (const key in this.colors) {
            this.colors[key].int = this.hexToInt(this.colors[key].hex);
        };
    };

    /**
     * Converts a hex string to decimal
     * @param hex A hex string
     * @returns The hex string in decimal form
     */
    public hexToInt(hex: string) {
        return hex.startsWith('#') ? parseInt(hex.replace('#', ''), 16) : parseInt(hex, 16);
    };

    /**
     * Fetch the predefined integer associated with a color
     * @param color color string (eg. red)
     * @returns Color integer
     */
    public getColor(color: string): number {
        const res = this.colors[color];
        return res ? res.int : null;
    };

    /**
     * Generate a crypto string. Defaults to uuid if type or data parameters are left out.
     * @param type Optional type (sha256, uuid, uuidv7)
     * @param data Data (only necessary if using sha256)
     * @returns The crypto string
     */
    public crypto(type?: string, data?: string): string {
        switch (type) {
            case 'sha256':
                return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
            case 'uuid':
                return crypto.randomUUID();
            case 'uuidv7':
                return crypto.randomUUIDv7();
            default:
                return crypto.randomUUID();
        };
    };

    /**
     * Returns a random integer between min and max
     * @param min Minimum number
     * @param max Maximum number
     * @returns The random number
     */
    public randomInt(min: number, max: number): number {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    };

    /**
     * 
     * @param channel A textable channel or interaction
     * @param content The message payload (content, components, embeds, etc.)
     * @param options Payload options (DM, pin, deleteAfter, etc.)
     * @returns 
     */
    public async sendMessage(channel: any, content: string, options?: any) {
        if (channel.isChatInputCommand()) {
            if (channel.deferred) {
                return await channel.editReply(content, options);
            } else {
                return await channel.reply(content, options);
            }
        }

        if (options.webhook) {
            return await this.bot.webhooks.execute(channel.id, content);
        };

        if (options.dm) {
            const user = options.dm.user;
            channel = await (this.client ? this.client.users.createDM(user.id) : user.getDMChannel())
            .catch(() => false);
            if (!channel) {
                return Promise.reject('Unable to get or create a DM with this user.');
            }
        };

        return await channel.send(content).then((msg: any) => {
            if (options.pin) {
                msg.pin();
            };
            if (options.deleteAfter) {
                setTimeout(() => {
                    msg.delete().catch(() => false);
                }, options.deleteAfter);
            }
            return msg;
        })

    }

}