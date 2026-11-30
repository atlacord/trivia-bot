import { ApplicationCommandOption, PermissionFlagsBits, TextChannel } from 'discord.js';
import { Command, CommandData } from '../../lib/structures';

export default class Feedback extends Command {
    public name         : string = 'feedback';
    public description  : string = 'Have suggestions or need to report an issue? Let us know!'
    public usage        : string = '/feedback';
    public args         : ApplicationCommandOption[] = [
                            {
                                type: 3,
                                name: 'category',
                                description: 'Choose the category that best-fits your feedback.',
                                autocomplete: true,
                                required: true
                            },
                            {
                                type: 3,
                                name: 'feedback',
                                description: 'Type your feedback here!',
                                required: true
                            }
                        ];
    public cooldown     : number = 5000;
    public permissions  : BigInt = PermissionFlagsBits.ViewChannel;
    public avatarGuild  : boolean = false;
    public options      : any    =  {};
    
    public async autocomplete(interaction: any) {
        let choices = [
            'Outdated question or answer',
            'Suggest a question',
            'Report a bug',
            'Other'
        ];

        try {
            let filtered;
            filtered = choices.slice(0, 25);
            const focusedValue = interaction.options.getFocused();
            if (focusedValue) {
                filtered = choices.filter(c => c.toLowerCase().includes(focusedValue.toLowerCase()));
            };

            await interaction.respond(filtered.slice(0, 25).map(choice => ({ name: choice, value: choice })))
        } catch (err: any) {
            if (err.code === 'AutocompleteInteractionOptionNoFocusedOption') {
                return;
            };
            this.bot.logger.error(err);
        };
    }

    public async execute({ interaction, options }: CommandData): Promise<any> {

            let response = {
                category: interaction.options.getString('category', true),
                feedback: interaction.options.getString('feedback', true)
            };

            let embed = {
                color: 0x66ff6b,
                title: 'New Feedback',
                fields: [
                    { name: 'User', value: `${interaction.user.username} (${interaction.user.id})` },
                    { name: 'Category', value: response.category },
                    { name: 'Comments', value: response.feedback },
                ],
                footer: {
                    text: `User ID: ${interaction.user.id}`,
                },
                timestamp: new Date().toISOString()
            }
            const channel = await this.bot.client.channels.fetch(this.config.logs.feedback) as TextChannel;
            await channel.send({
                embeds: [embed]
            })
        interaction.reply('Thanks! Your feedback has been sent to the developers. If you need further support, please join the [support server](https://discord.gg/avatar).');
    };
}