import { ChatInputCommandInteraction, MessageFlags, ContainerComponent, InteractionReplyOptions, TextChannel, User } from 'discord.js';
import crypto from 'crypto';
import DiscordClient from '../../core/Bot';
import { Document } from 'mongoose';

export interface Question {
    question: string;
    answers: string[];
    image?: string;
};

export interface Session {
    id: string;
    user: User
    list: Question[];
    topic: string,
    currentQuestion?: Question;
    questionNumber: number;
    score: number;
    timeLimit: number;
    maxScore: number;
    maxQuestions: number;
};

export interface SessionOptions {
    user: User | any;
    list: Question[];
    topic: string;
    timeLimit?: number;
    maxScore?: number;
    maxQuestions?: number;
};

export default class TriviaSession {
    public bot: DiscordClient
    private interaction: ChatInputCommandInteraction;
    private session: Session;
    private reply: Map<string, any>;
    private playing: boolean;
    public dbdoc: any;

    constructor(bot: DiscordClient, interaction: ChatInputCommandInteraction, options: SessionOptions) {
        this.bot = bot;
        this.interaction = interaction;
        this.session = this.createSession(options);
        this.reply = new Map();
        this.playing = true;
        this.bot.client.emit('triviaSessionCreate', this.session, this.interaction.guild)
        this.runTrivia();
    };

    public createSession(options: SessionOptions): Session {
        const sessionID = crypto.randomUUID();
        this.dbdoc = {
            _id: sessionID,
            guild: this.interaction.guild.id,
            user: options.user.id,
            topic: options.topic,
            questions: options.maxQuestions,
            score: 0,
            createdAt: new Date()
        };

        async () =>  {
            await this.bot.db.models['Session'].insertOne(this.dbdoc);
        };

        return {
            id: sessionID,
            user: options.user,
            list: options.list,
            topic: options.topic,
            questionNumber: 0,
            score: 0,
            timeLimit: options.timeLimit || 15000,
            maxScore: options.maxScore || 10000,
            maxQuestions: options.maxQuestions || 10
        }
    };

    public async sendMessage(options: any, components?: Record<string, unknown>) {
        let c;
        if (components) {
            c = components;
        } else {
            c = {
                type: 17,
                accent_color: options.color,
                components: [
                    {
                        type: 10,
                        content: `## ${options.heading}`
                    },
                    {
                        type: 14,
                        divider: true,
                        spacing: 1
                    },
                    {
                        type: 10,
                        content: `${options.content}`
                    },
                    {
                        type: 1,
                        components: [
                            {
                                type: 2,
                                style: 3,
                                custom_id: `${this.session.id}:score:button`,
                                label: `Score: ${this.session.score}`,
                                disabled: true,
                            }
                        ]
                    },
                ]
            }
        };
        let payload: any = {
            flags: MessageFlags.IsComponentsV2,
            components: [c]
        };

        let reply;
        if (this.reply.has(`${this.session.id}:reply`)) {
            reply = this.reply.get(`${this.session.id}:reply`);
            reply = reply.edit(payload);
        } else {
            reply = await this.interaction.reply(payload);
            this.reply.set(`${this.session.id}:reply`, reply);
        };
        return reply;
    };

    public checkAnswer(answer: string): boolean {
        for (let a of this.session.currentQuestion!.answers) {
            if (answer.toLowerCase() === a.toLowerCase()) {
                return true;
            };
        };
        return false;
    }

    public async endGame(): Promise<boolean> {
        const session = await this.bot.db.models['Session'].findById(this.session.id);
        session.score = this.session.score;
        await session.save();
        
        this.bot.client.emit('triviaSessionDelete', this.session, this.interaction.guild)
        this.playing = false;
        return false;
    };

    public newQuestion(): Question {
        const selected = crypto.randomInt(0, this.session.list.length);
        const question = this.session.list[selected];
        this.session.list.splice(selected, 1);
        return question;
    };

    public async feedback(endMessage: any): Promise<void> {
        const modal = {
            custom_id: `${this.session.id}:feedback`,
            title: 'Submit Feedback',
            components: [
                {
                    type: 18,
                    label: 'Category',
                    component: {
                        type: 3,
                        custom_id: `${this.session.id}:feedback_category`,
                        placeholder: 'Select the category most relevant to your feedback.',
                        options: [
                            {
                                label: 'Outdated question or answer',
                                value: 'outdated',
                                description: 'Is a question or answer outdated or incorrect? Let us know!',
                            },
                            {
                                label: 'Suggest a question',
                                value: 'suggestion',
                                description: 'Have an idea for an additional question? Let us know!',
                            },
                            {
                                label: 'Bug Report',
                                value: 'bug',
                                description: 'Use this category to report bugs or any other issues you encountered.',
                            },
                            {
                                label: 'Other',
                                value: 'other',
                                description: 'For feedback that doesn\'t fit any of the other categories.',
                            },
                        ]
                    }
                },
                {
                    type: 18,
                    label: 'Comments',
                    description: 'Anything you type in the box below will be sent to the developers.',
                    component: {
                        type: 4,
                        custom_id: `${this.session.id}:feedback_comments`,
                        style: 2,
                        min_length: 10,
                        max_length: 4000,
                        placeholder: 'Write your feedback here.',
                        required: true
                    }
                }
            ]
        };

        try {
            let buttonInteraction = await endMessage.awaitMessageComponent({
                filter: (interaction: any) => (interaction.customId === `${this.session.id}:feedback:button`) && (interaction.user.id === this.session.user.id),
                time: 60000
            });

            await buttonInteraction.showModal(modal);

            let modalInteraction = await buttonInteraction.awaitModalSubmit({
                filter: (interaction: any) => (interaction.customId === modal.custom_id) && (interaction.user.id === this.session.user.id),
                time: 60000
            });

            let response = {
                category: modalInteraction.fields.getStringSelectValues(`${this.session.id}:feedback_category`)[0],
                feedback: modalInteraction.fields.getTextInputValue(`${this.session.id}:feedback_comments`).trim()
            };

            let embed = {
                color: this.bot.utils.getColor('green'),
                title: 'New Feedback',
                fields: [
                    { name: 'Category', value: response.category },
                    { name: 'User', value: `${this.session.user.username} (${this.session.user.id})` },
                    { name: 'Session Topic', value: this.session.topic },
                    { name: 'Comments', value: response.feedback },
                ],
                footer: {
                    text: `Session ID: ${this.session.id}`,
                },
                timestamp: new Date().toISOString()
            }
            this.bot.webhooks.execute(this.bot.webhooks.channels.feedback, { embeds: [embed] });
            await modalInteraction.reply('Thanks! Your feedback has been sent to the developers. If you need further support, please join the [support server](https://discord.gg/avatar).')
        } catch (err: any) {
            this.bot.logger.error(err);
        }
    };

    public async runTrivia() {
        await this.bot.db.models['Session'].insertOne(this.dbdoc);
        while (this.playing) {
            // End game if user exceeds the maximum score or questions
            // if ((this.session.maxScore && (this.session.score >= this.session.maxScore) || this.session.questionNumber > this.session.maxQuestions)) {
            if (this.session.questionNumber >= this.session.maxQuestions) {
                let endMessage = await this.sendMessage({},
                    {
                        type: 17,
                        accent_color: this.bot.utils.getColor('red'),
                        components: [
                            {
                                type: 10,
                                content: `## Game Over`
                            },
                            {
                                type: 14,
                                divider: true,
                                spacing: 1
                            },
                            {
                                type: 10,
                                content: 'We\'re out of questions! Thanks for playing!'
                            },
                            {
                                type: 1,
                                components: [
                                    {
                                        type: 2,
                                        style: 1,
                                        custom_id: `${this.session.id}:feedback:button`,
                                        label: 'Submit Feedback'
                                    },
                                    {
                                        type: 2,
                                        style: 3,
                                        custom_id: `${this.session.id}:score:button`,
                                        label: `Score: ${this.session.score}`,
                                        disabled: true,
                                    }
                                ]
                            }
                        ]
                    }
                );
                this.feedback(endMessage);
                this.endGame();
                break;
            };

            this.session.currentQuestion = this.newQuestion();
            this.session.questionNumber = this.session.questionNumber! += 1;

            let revealMessages = [
                `I know this one! ${this.session.currentQuestion.answers[0]}`,
                `Easy: ${this.session.currentQuestion.answers[0]}.`,
                `Oh really? It's ${this.session.currentQuestion.answers[0]} of course.`
            ];

            let failMessages = [
                'To the next one, I guess...',
                'Moving on....',
                'I\'m sure you\'ll know the answer to the next one.',
                'Next one.'
            ];

            let container: any = {
                type: 17,
                accent_color: this.bot.utils.getColor('lotus'),
                components: [
                    // Header
                    {
                        type: 10,
                        content: `## Question ${this.session.questionNumber}`
                    },
                    //Question content
                    {
                        type: 10,
                        content: `### ${this.session.currentQuestion!.question}`
                    },
                    // Separator
                    {
                        type: 14,
                        divider: true,
                        spacing: 1
                    },
                    // Button row for answer submission
                ]
            };

            let actionRow = {
                type: 1,
                components: [
                    {
                        type: 2,
                        custom_id: `${this.session.id}:submit:button`,
                        label: 'Click here to submit your answer',
                        style: 1
                    },
                    {
                        type: 2,
                        style: 3,
                        custom_id: `${this.session.id}:question:score:button`,
                        label: `Score: ${this.session.score}`,
                        disabled: true,
                    }
                ]
            };

            let topicComponent = {
                type: 10,
                content: `Topic: ${this.session.topic}`
            };

            let answerComponent = {
                type: 10,
                content: `-# You have 15 seconds to answer!`
            };

            // Add image if the question has one
            if (this.session.currentQuestion.image) {
                container.components.push({ type: 12, items: [{ media: { url: this.session.currentQuestion.image }}]})
            };

            // Finally, add the buttons
            container.components.push(actionRow, topicComponent, answerComponent);

            let quizMessage = await this.sendMessage({}, container);

            try {
                let buttonInteraction = await quizMessage.awaitMessageComponent({
                    filter: (interaction: any) => (interaction.customId === `${this.session.id}:submit:button`) && (interaction.user.id === this.session.user.id),
                    time: this.session.timeLimit
                });
                
                const modal = {
                    custom_id: `${this.session.id}:modal`,
                    title: 'Submit Answer',
                    components: [
                        {
                            type: 18,
                            label: `Question ${this.session.questionNumber} - ${this.session.currentQuestion.question}`,
                            description: 'Enter your answer here',
                            component: {
                                type: 4,
                                custom_id: 'answer',
                                style: 2,
                                max_length: 4000,
                                placeholder: 'A very interesting question response.',
                                required: true
                            }
                        }
                    ]
                };

                if (modal.components[0].label.length > 45) {
                    modal.components[0].label = `Question ${this.session.questionNumber}`;
                };

                await buttonInteraction.showModal(modal);

                let modalInteraction = await buttonInteraction.awaitModalSubmit({
                    filter: (interaction: any) => (interaction.customId === modal.custom_id) && (interaction.user.id === this.session.user.id),
                    time: this.session.timeLimit
                });

                const answer = await modalInteraction.fields.getTextInputValue('answer').trim().toLowerCase();
                if (this.checkAnswer(answer)) {
                    modalInteraction.deferUpdate();
                    this.session.score += 1000;
                    await this.sendMessage({ color: this.bot.utils.getColor('green'), heading: 'Correct!', content: `You got it ${this.interaction.user.username}! **+1** to you.`});
                    await new Promise(resolve => setTimeout(resolve, 5000));
                } else {
                    modalInteraction.deferUpdate();
                    await this.sendMessage({ color: this.bot.utils.getColor('red'), heading: 'Incorrect', content: `The correct answer is **${this.session.currentQuestion.answers[0]}**. ${failMessages[Math.floor(crypto.randomInt(0, failMessages.length))]}` });
                    await new Promise(resolve => setTimeout(resolve, 5000));
                }
            } catch {
                await this.sendMessage({ color: this.bot.utils.getColor('red'), heading: 'Time\'s up!', content: `The correct answer was **${this.session.currentQuestion!.answers[0]}**. Moving on...`});
                await new Promise(resolve => setTimeout(resolve, 5000));
            }
        }
    }
}