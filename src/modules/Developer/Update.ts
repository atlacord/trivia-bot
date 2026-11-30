import { ApplicationCommandOption, MessageComponent, PermissionFlagsBits, TextChannel } from 'discord.js';
import { Command, CommandData } from '../../lib/structures';
import { exec } from 'child_process';

export default class Update extends Command {
    public name         : string    = 'update';
    public description  : string    = 'Update the bot'
    public usage        : string    = '/feedback';
    public args         : ApplicationCommandOption[] = []
    public cooldown     : number    = 5000;
    public permissions  : BigInt    = PermissionFlagsBits.Administrator;
    public avatarGuild  : boolean   = true;
    public options      : any       =  {};
    public reply       : Map<string, any> = null;

    constructor() {
        super();
        this.reply = new Map();
    }

    public async sendMessage(interaction: any, message: string) {
        let reply;
        if (this.reply.has(`${interaction.id}:reply`)) {
            reply = this.reply.get(`${interaction.id}:reply`);
            reply = reply.edit(message);
        } else {
            reply = await interaction.reply(message);
            this.reply.set(`${interaction.id}:reply`, reply);
        };
        return reply;
    };
    
    public async execute({ interaction, options }: CommandData): Promise<any> {
        try { 
            await this.sendMessage(interaction, 'Updating...');
            exec('npm run build');
            await this.sendMessage(interaction, 'Attempting to restart...');
            exec('pm2 restart trivia-bot');
        } catch (err: any) {
            await this.sendMessage(interaction, err.message);
            this.bot.logger.error(err);
        };
    };
}