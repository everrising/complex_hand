class CookingGame {
    constructor() {
        this.currentScreen = 'start';
        this.purchasedItems = [];
        this.ingredients = [];
        this.currentStep = 0;
        this.selectedTool = null;
        this.completedSteps = [];
        this.dishInPlate = false;
        this.dishServed = false;
        
        // 评分系统
        this.score = 100;
        this.maxScore = 100;
        this.correctActions = 0;
        this.wrongActions = 0;
        
        // 游戏模式
        this.gameMode = 'normal'; // normal, creative, customer, hard
        
        // 创意模式 - 操作历史
        this.operationHistory = [];
        
        // 高难模式相关
        this.isHardMode = false;
        this.currentHeat = null; // null, 'low', 'medium', 'high'
        this.isCooking = false;
        this.cookingStartTime = 0;
        this.cookingElapsedTime = 0;
        this.timerInterval = null;
        
        // 高难模式 - 每个步骤的烹饪记录
        this.stepCookingRecords = []; // [{stepId, selectedHeat, actualTime, idealHeat, idealTime, heatPenalty, timePenalty}]
        
        // 顾客模式相关
        this.currentCustomer = null;
        this.customerRequirements = [];
        
        // 顾客数据
        this.customers = [
            { name: '张先生', avatar: '👨' },
            { name: '李女士', avatar: '👩' },
            { name: '王叔叔', avatar: '🧔' },
            { name: '赵阿姨', avatar: '👵' },
            { name: '小明', avatar: '👦' },
            { name: '小红', avatar: '👧' },
            { name: '外国友人', avatar: '👨‍🦱' },
            { name: '美食评论家', avatar: '🧑‍🍳' }
        ];
        
        // 顾客要求类型（只保留有实际游戏逻辑的要求，且符合常识）
        this.requirementTypes = [
            {
                type: 'exclude_ingredient',
                name: '不吃某食材',
                generate: (recipe) => {
                    if (recipe.requiredIngredients.length <= 1) return null;
                    
                    let availableIngredients = [];
                    
                    const lastStep = recipe.steps[recipe.steps.length - 1];
                    let lastStepIngredients = [];
                    if (lastStep.order && lastStep.order.length > 0) {
                        lastStepIngredients = [...lastStep.order];
                    } else if (lastStep.ingredients && lastStep.ingredients.length > 0) {
                        lastStepIngredients = [...lastStep.ingredients];
                    } else if (lastStep.actions && lastStep.actions.length > 0) {
                        lastStepIngredients = lastStep.actions
                            .filter(action => typeof action === 'string')
                            .map(action => action.split('_').slice(1).join('_'))
                            .filter(id => recipe.requiredIngredients.includes(id));
                    }
                    
                    const mainIngredients = lastStepIngredients.length > 0 ? lastStepIngredients : recipe.requiredIngredients;
                    
                    for (let i = 0; i < recipe.steps.length - 1; i++) {
                        const step = recipe.steps[i];
                        let stepIngredients = [];
                        
                        if (step.ingredients && step.ingredients.length > 0) {
                            stepIngredients = [...step.ingredients];
                        } else if (step.order && step.order.length > 0) {
                            stepIngredients = [...step.order];
                        } else if (step.actions && step.actions.length > 0) {
                            stepIngredients = step.actions
                                .filter(action => typeof action === 'string')
                                .map(action => action.split('_').slice(1).join('_'))
                                .filter(id => recipe.requiredIngredients.includes(id));
                        }
                        
                        const sideIngredients = stepIngredients.filter(id => !mainIngredients.slice(1).includes(id) && mainIngredients.indexOf(id) > 0);
                        
                        if (sideIngredients.length > 0) {
                            availableIngredients = [...new Set([...availableIngredients, ...sideIngredients])];
                        }
                    }
                    
                    if (availableIngredients.length === 0 && mainIngredients.length > 1) {
                        availableIngredients = mainIngredients.slice(1);
                    }
                    
                    if (availableIngredients.length === 0) {
                        availableIngredients = recipe.requiredIngredients.slice(1);
                    }
                    
                    if (availableIngredients.length === 0) return null;
                    
                    const randomIngredient = availableIngredients[Math.floor(Math.random() * availableIngredients.length)];
                    const ingredientName = this.getIngredientName(randomIngredient);
                    
                    return {
                        type: 'exclude_ingredient',
                        ingredient: randomIngredient,
                        text: `不吃${ingredientName}`,
                        check: (action, ingredientId) => {
                            return ingredientId === randomIngredient;
                        }
                    };
                }
            },
            {
                type: 'must_use_tool',
                name: '必须使用某工具',
                generate: (recipe) => {
                    if (recipe.requiredTools.length <= 1) return null;
                    
                    const toolsToConsider = recipe.requiredTools.filter(t => t !== 'sink' && t !== 'stove');
                    if (toolsToConsider.length === 0) return null;
                    
                    const stepToolCounts = {};
                    for (const step of recipe.steps) {
                        if (!stepToolCounts[step.tool]) {
                            stepToolCounts[step.tool] = 0;
                        }
                        stepToolCounts[step.tool]++;
                    }
                    
                    const toolsNotRequired = toolsToConsider.filter(t => {
                        const toolStepCount = stepToolCounts[t] || 0;
                        for (const step of recipe.steps) {
                            if (step.tool === t) {
                                if (step.ingredients && step.ingredients.length > 0) {
                                    return true;
                                }
                                if (step.exclude) {
                                    return true;
                                }
                            }
                        }
                        return toolStepCount === 0;
                    });
                    
                    let availableTools = toolsNotRequired.length > 0 ? toolsNotRequired : toolsToConsider;
                    
                    availableTools = availableTools.filter(t => {
                        let isOnlyToolForSomeStep = false;
                        for (const step of recipe.steps) {
                            if (step.tool === t) {
                                const otherToolsCanDo = recipe.requiredTools.some(other => {
                                    if (other === t) return false;
                                    if (other === 'sink' || other === 'stove') return false;
                                    
                                    const otherToolAction = this.toolActions[other];
                                    const thisToolAction = this.toolActions[t];
                                    if (otherToolAction && thisToolAction) {
                                        if (otherToolAction.toState === thisToolAction.toState) {
                                            return true;
                                        }
                                    }
                                    return false;
                                });
                                
                                if (!otherToolsCanDo) {
                                    isOnlyToolForSomeStep = true;
                                    break;
                                }
                            }
                        }
                        return !isOnlyToolForSomeStep;
                    });
                    
                    if (availableTools.length === 0) return null;
                    
                    const randomTool = availableTools[Math.floor(Math.random() * availableTools.length)];
                    const toolName = this.getToolName(randomTool);
                    
                    return {
                        type: 'must_use_tool',
                        tool: randomTool,
                        text: `必须使用${toolName}`,
                        check: (action, toolId) => {
                            return toolId === randomTool;
                        },
                        used: false
                    };
                }
            },
            {
                type: 'exclude_tool',
                name: '不使用某工具',
                generate: (recipe) => {
                    if (recipe.requiredTools.length <= 2) return null;
                    
                    const toolsToExclude = recipe.requiredTools.filter(t => t !== 'sink' && t !== 'stove');
                    if (toolsToExclude.length <= 1) return null;
                    
                    let availableTools = [];
                    
                    for (const tool of toolsToExclude) {
                        let canExclude = true;
                        
                        for (const step of recipe.steps) {
                            if (step.tool === tool) {
                                let stepIngredients = [];
                                
                                if (step.ingredients && step.ingredients.length > 0) {
                                    stepIngredients = [...step.ingredients];
                                } else if (step.order && step.order.length > 0) {
                                    stepIngredients = [...step.order];
                                } else if (step.actions && step.actions.length > 0) {
                                    stepIngredients = step.actions
                                        .filter(action => typeof action === 'string')
                                        .map(action => action.split('_').slice(1).join('_'))
                                        .filter(id => recipe.requiredIngredients.includes(id));
                                } else if (step.exclude) {
                                    stepIngredients = recipe.requiredIngredients.filter(id => !step.exclude.includes(id));
                                } else {
                                    stepIngredients = [...recipe.requiredIngredients];
                                }
                                
                                const mainIngredient = recipe.requiredIngredients[0];
                                if (stepIngredients.includes(mainIngredient)) {
                                    canExclude = false;
                                    break;
                                }
                                
                                const otherToolsCanHandle = recipe.requiredTools.some(other => {
                                    if (other === tool) return false;
                                    if (other === 'sink' || other === 'stove') return false;
                                    
                                    const otherToolAction = this.toolActions[other];
                                    const thisToolAction = this.toolActions[tool];
                                    if (otherToolAction && thisToolAction) {
                                        if (otherToolAction.toState === thisToolAction.toState) {
                                            return true;
                                        }
                                    }
                                    return false;
                                });
                                
                                if (!otherToolsCanHandle && stepIngredients.length > 0) {
                                    canExclude = false;
                                    break;
                                }
                            }
                        }
                        
                        if (canExclude) {
                            availableTools.push(tool);
                        }
                    }
                    
                    if (availableTools.length === 0) return null;
                    
                    const randomTool = availableTools[Math.floor(Math.random() * availableTools.length)];
                    const toolName = this.getToolName(randomTool);
                    
                    return {
                        type: 'exclude_tool',
                        tool: randomTool,
                        text: `不使用${toolName}`,
                        check: (action, toolId) => {
                            return toolId === randomTool;
                        }
                    };
                }
            }
        ];
        
        // 所有可用厨具定义
        this.allTools = {
            sink: { id: 'sink', name: '洗菜池', icon: '🚰' },
            cutting_board: { id: 'cutting_board', name: '砧板+刀', icon: '🪵' },
            bowl: { id: 'bowl', name: '碗', icon: '🥣' },
            stove: { id: 'stove', name: '炉灶+锅', icon: '🔥' },
            rice_cooker: { id: 'rice_cooker', name: '电饭煲', icon: '🍚' },
            steamer: { id: 'steamer', name: '蒸锅', icon: '🫕' },
            blender: { id: 'blender', name: '搅拌机', icon: '🫙' },
            pressure_cooker: { id: 'pressure_cooker', name: '压力锅', icon: '🍲' },
            whisk: { id: 'whisk', name: '打蛋器', icon: '🥄' },
            grater: { id: 'grater', name: '擦丝器', icon: '🫚' }
        };
        
        // 工具操作映射：定义每个工具对应的操作和状态转换
        this.toolActions = {
            sink: {
                action: '清洗',
                fromState: 'raw',
                toState: 'washed'
            },
            cutting_board: {
                action: '切',
                fromState: 'washed',
                toState: 'cut'
            },
            bowl: {
                action: '打',
                fromState: ['raw', 'washed', 'cut'],
                toState: 'beaten'
            },
            stove: {
                action: '炒',
                fromState: ['cut', 'beaten', 'washed', 'cooked'],
                toState: 'cooked'
            },
            rice_cooker: {
                action: '煮',
                fromState: 'washed',
                toState: 'cooked'
            },
            steamer: {
                action: '蒸',
                fromState: ['washed', 'cut', 'beaten'],
                toState: 'cooked'
            },
            pressure_cooker: {
                action: '炖',
                fromState: ['cut', 'cooked'],
                toState: 'cooked'
            },
            whisk: {
                action: '打',
                fromState: 'washed',
                toState: 'beaten'
            },
            blender: {
                action: '搅拌',
                fromState: ['cut', 'beaten'],
                toState: 'mixed'
            },
            grater: {
                action: '擦',
                fromState: 'washed',
                toState: 'grated'
            }
        };
        
        // 所有可用食材定义
        this.allIngredients = {
            tomato: { id: 'tomato', name: '西红柿', icon: '🍅' },
            egg: { id: 'egg', name: '鸡蛋', icon: '🥚' },
            lettuce: { id: 'lettuce', name: '生菜', icon: '🥬' },
            rice: { id: 'rice', name: '米饭', icon: '🍚' },
            carrot: { id: 'carrot', name: '胡萝卜', icon: '🥕' },
            onion: { id: 'onion', name: '洋葱', icon: '🧅' },
            cucumber: { id: 'cucumber', name: '黄瓜', icon: '🥒' },
            potato: { id: 'potato', name: '土豆', icon: '🥔' },
            pork: { id: 'pork', name: '五花肉', icon: '🥩' },
            fish: { id: 'fish', name: '鱼', icon: '🐟' },
            shrimp: { id: 'shrimp', name: '虾', icon: '🦐' },
            green_onion: { id: 'green_onion', name: '葱', icon: '🧄' },
            ginger: { id: 'ginger', name: '姜', icon: '🫚' },
            apple: { id: 'apple', name: '苹果', icon: '🍎' },
            banana: { id: 'banana', name: '香蕉', icon: '🍌' },
            salad_dressing: { id: 'salad_dressing', name: '沙拉酱', icon: '🫗' },
            soy_sauce: { id: 'soy_sauce', name: '酱油', icon: '🫙' },
            cooking_wine: { id: 'cooking_wine', name: '料酒', icon: '🍶' }
        };
        
        // 超市货架上的干扰食材（非必需）
        this.distractorIngredients = ['apple', 'banana', 'soy_sauce', 'cooking_wine'];
        
        // 所有菜谱定义
        this.recipeLibrary = {
            tomato_egg: {
                id: 'tomato_egg',
                name: '西红柿炒鸡蛋',
                icon: '🍳',
                description: '经典家常菜，酸甜可口',
                requiredIngredients: ['tomato', 'egg', 'lettuce'],
                requiredTools: ['sink', 'cutting_board', 'bowl', 'stove'],
                steps: [
                    {
                        id: 1,
                        title: '准备食材',
                        description: '将所有食材（西红柿、鸡蛋、生菜）清洗干净',
                        tool: 'sink',
                        actions: ['wash_tomato', 'wash_egg', 'wash_lettuce'],
                        idealHeat: null,
                        idealTime: 30,
                        heatTolerance: 0,
                        timeTolerance: 15,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 10
                    },
                    {
                        id: 2,
                        title: '切菜',
                        description: '将西红柿和生菜切成小块（鸡蛋不需要切）',
                        tool: 'cutting_board',
                        actions: ['cut_tomato', 'cut_lettuce'],
                        exclude: ['egg'],
                        idealHeat: null,
                        idealTime: 45,
                        heatTolerance: 0,
                        timeTolerance: 20,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 10
                    },
                    {
                        id: 3,
                        title: '打鸡蛋',
                        description: '将鸡蛋打入碗中并搅拌均匀',
                        tool: 'bowl',
                        actions: ['beat_egg'],
                        idealHeat: null,
                        idealTime: 20,
                        heatTolerance: 0,
                        timeTolerance: 10,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    },
                    {
                        id: 4,
                        title: '炒菜',
                        description: '按顺序放入锅中炒熟：西红柿 → 生菜 → 鸡蛋',
                        tool: 'stove',
                        order: ['tomato', 'lettuce', 'egg'],
                        idealHeat: 'medium',
                        idealTime: 90,
                        heatTolerance: 1,
                        timeTolerance: 20,
                        maxHeatPenalty: 20,
                        maxTimePenalty: 25
                    }
                ],
                creativeVariants: {
                    classic: {
                        name: '西红柿炒鸡蛋',
                        icon: '🍳',
                        description: '经典家常菜，先切菜再打鸡蛋',
                        conditions: [
                            { action: 'cut', ingredient: 'tomato' },
                            { action: 'cut', ingredient: 'lettuce' },
                            { action: 'beat', ingredient: 'egg' }
                        ],
                        requiredOrder: ['cut_tomato', 'cut_lettuce', 'beat_egg']
                    },
                    omelette: {
                        name: '蛋包饭',
                        icon: '🥞',
                        description: '先打鸡蛋，再处理蔬菜',
                        conditions: [
                            { action: 'beat', ingredient: 'egg' },
                            { action: 'cut', ingredient: 'tomato' },
                            { action: 'cut', ingredient: 'lettuce' }
                        ],
                        requiredOrder: ['beat_egg', 'cut_tomato', 'cut_lettuce']
                    },
                    friedEgg: {
                        name: '煎鸡蛋',
                        icon: '🍳',
                        description: '只做鸡蛋料理',
                        conditions: [
                            { action: 'beat', ingredient: 'egg' }
                        ],
                        requiredOrder: ['beat_egg'],
                        exclude: ['cut_tomato', 'cut_lettuce']
                    },
                    salad: {
                        name: '蔬菜沙拉',
                        icon: '🥗',
                        description: '只切蔬菜，不打鸡蛋',
                        conditions: [
                            { action: 'cut', ingredient: 'tomato' },
                            { action: 'cut', ingredient: 'lettuce' }
                        ],
                        requiredOrder: ['cut_tomato', 'cut_lettuce'],
                        exclude: ['beat_egg']
                    }
                }
            },
            egg_fried_rice: {
                id: 'egg_fried_rice',
                name: '蛋炒饭',
                icon: '🍚',
                description: '粒粒分明的黄金蛋炒饭',
                requiredIngredients: ['rice', 'egg', 'carrot', 'green_onion'],
                requiredTools: ['sink', 'cutting_board', 'bowl', 'rice_cooker', 'stove'],
                steps: [
                    {
                        id: 1,
                        title: '准备食材',
                        description: '将米饭、鸡蛋、胡萝卜、葱清洗干净',
                        tool: 'sink',
                        actions: ['wash_rice', 'wash_egg', 'wash_carrot', 'wash_green_onion'],
                        idealHeat: null,
                        idealTime: 40,
                        heatTolerance: 0,
                        timeTolerance: 20,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 10
                    },
                    {
                        id: 2,
                        title: '切菜',
                        description: '将胡萝卜和葱切成小丁',
                        tool: 'cutting_board',
                        actions: ['cut_carrot', 'cut_green_onion'],
                        exclude: ['rice', 'egg'],
                        idealHeat: null,
                        idealTime: 50,
                        heatTolerance: 0,
                        timeTolerance: 25,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 10
                    },
                    {
                        id: 3,
                        title: '打鸡蛋',
                        description: '将鸡蛋打入碗中并搅拌均匀',
                        tool: 'bowl',
                        actions: ['beat_egg'],
                        idealHeat: null,
                        idealTime: 20,
                        heatTolerance: 0,
                        timeTolerance: 10,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    },
                    {
                        id: 4,
                        title: '煮饭',
                        description: '用电饭煲将米饭煮熟',
                        tool: 'rice_cooker',
                        actions: ['cook_rice'],
                        idealHeat: 'medium',
                        idealTime: 120,
                        heatTolerance: 1,
                        timeTolerance: 30,
                        maxHeatPenalty: 15,
                        maxTimePenalty: 20
                    },
                    {
                        id: 5,
                        title: '炒饭',
                        description: '按顺序放入锅中翻炒：鸡蛋 → 米饭 → 胡萝卜 → 葱',
                        tool: 'stove',
                        order: ['egg', 'rice', 'carrot', 'green_onion'],
                        idealHeat: 'high',
                        idealTime: 100,
                        heatTolerance: 1,
                        timeTolerance: 25,
                        maxHeatPenalty: 20,
                        maxTimePenalty: 25
                    }
                ],
                creativeVariants: {
                    classic: {
                        name: '蛋炒饭',
                        icon: '🍚',
                        description: '粒粒分明的黄金蛋炒饭',
                        conditions: [
                            { action: 'cut', ingredient: 'carrot' },
                            { action: 'cut', ingredient: 'green_onion' },
                            { action: 'beat', ingredient: 'egg' },
                            { action: 'cook', ingredient: 'rice' }
                        ],
                        requiredOrder: ['cut_carrot', 'cut_green_onion', 'beat_egg', 'cook_rice']
                    }
                }
            },
            fresh_salad: {
                id: 'fresh_salad',
                name: '清爽蔬菜沙拉',
                icon: '🥗',
                description: '健康美味的蔬菜沙拉',
                requiredIngredients: ['lettuce', 'tomato', 'cucumber', 'salad_dressing'],
                requiredTools: ['sink', 'cutting_board', 'bowl', 'blender'],
                steps: [
                    {
                        id: 1,
                        title: '准备食材',
                        description: '将生菜、西红柿、黄瓜清洗干净',
                        tool: 'sink',
                        actions: ['wash_lettuce', 'wash_tomato', 'wash_cucumber'],
                        idealHeat: null,
                        idealTime: 35,
                        heatTolerance: 0,
                        timeTolerance: 15,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    },
                    {
                        id: 2,
                        title: '切菜',
                        description: '将所有蔬菜切成适合的大小',
                        tool: 'cutting_board',
                        actions: ['cut_lettuce', 'cut_tomato', 'cut_cucumber'],
                        idealHeat: null,
                        idealTime: 60,
                        heatTolerance: 0,
                        timeTolerance: 25,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 12
                    },
                    {
                        id: 3,
                        title: '放入碗中',
                        description: '将切好的蔬菜放入碗中',
                        tool: 'bowl',
                        actions: ['beat_lettuce', 'beat_tomato', 'beat_cucumber'],
                        idealHeat: null,
                        idealTime: 20,
                        heatTolerance: 0,
                        timeTolerance: 10,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 6
                    },
                    {
                        id: 4,
                        title: '加入沙拉酱',
                        description: '将沙拉酱加入碗中',
                        tool: 'bowl',
                        actions: ['beat_salad_dressing'],
                        idealHeat: null,
                        idealTime: 10,
                        heatTolerance: 0,
                        timeTolerance: 5,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 4
                    },
                    {
                        id: 5,
                        title: '搅拌均匀',
                        description: '使用搅拌器将所有食材搅拌均匀',
                        tool: 'blender',
                        actions: ['beat_lettuce', 'beat_tomato', 'beat_cucumber', 'beat_salad_dressing'],
                        idealHeat: null,
                        idealTime: 25,
                        heatTolerance: 0,
                        timeTolerance: 12,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    }
                ],
                creativeVariants: {
                    classic: {
                        name: '清爽蔬菜沙拉',
                        icon: '🥗',
                        description: '健康美味的蔬菜沙拉',
                        conditions: [
                            { action: 'cut', ingredient: 'lettuce' },
                            { action: 'cut', ingredient: 'tomato' },
                            { action: 'cut', ingredient: 'cucumber' }
                        ],
                        requiredOrder: ['cut_lettuce', 'cut_tomato', 'cut_cucumber']
                    }
                }
            },
            braised_pork: {
                id: 'braised_pork',
                name: '红烧肉',
                icon: '🍖',
                description: '肥而不腻的经典红烧肉',
                requiredIngredients: ['pork', 'potato', 'carrot', 'green_onion', 'ginger'],
                requiredTools: ['sink', 'cutting_board', 'pressure_cooker', 'stove'],
                steps: [
                    {
                        id: 1,
                        title: '准备食材',
                        description: '将五花肉、土豆、胡萝卜、葱、姜清洗干净',
                        tool: 'sink',
                        actions: ['wash_pork', 'wash_potato', 'wash_carrot', 'wash_green_onion', 'wash_ginger'],
                        idealHeat: null,
                        idealTime: 50,
                        heatTolerance: 0,
                        timeTolerance: 20,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 10
                    },
                    {
                        id: 2,
                        title: '切菜',
                        description: '将五花肉、土豆、胡萝卜切成块，葱姜切末',
                        tool: 'cutting_board',
                        actions: ['cut_pork', 'cut_potato', 'cut_carrot', 'cut_green_onion', 'cut_ginger'],
                        idealHeat: null,
                        idealTime: 70,
                        heatTolerance: 0,
                        timeTolerance: 30,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 12
                    },
                    {
                        id: 3,
                        title: '焯水',
                        description: '将五花肉放入锅中焯水去血沫',
                        tool: 'stove',
                        actions: ['wash_pork'],
                        idealHeat: 'high',
                        idealTime: 60,
                        heatTolerance: 1,
                        timeTolerance: 15,
                        maxHeatPenalty: 15,
                        maxTimePenalty: 15
                    },
                    {
                        id: 4,
                        title: '炖煮',
                        description: '将所有食材放入压力锅中，加入调料炖煮',
                        tool: 'pressure_cooker',
                        actions: ['wash_pork', 'wash_potato', 'wash_carrot', 'wash_green_onion', 'wash_ginger'],
                        idealHeat: 'low',
                        idealTime: 180,
                        heatTolerance: 1,
                        timeTolerance: 40,
                        maxHeatPenalty: 25,
                        maxTimePenalty: 30
                    }
                ],
                creativeVariants: {
                    classic: {
                        name: '红烧肉',
                        icon: '🍖',
                        description: '肥而不腻的经典红烧肉',
                        conditions: [
                            { action: 'cut', ingredient: 'pork' },
                            { action: 'cut', ingredient: 'potato' },
                            { action: 'cut', ingredient: 'carrot' }
                        ],
                        requiredOrder: ['cut_pork', 'cut_potato', 'cut_carrot']
                    }
                }
            },
            steamed_fish: {
                id: 'steamed_fish',
                name: '清蒸鱼',
                icon: '🐟',
                description: '鲜嫩清淡的清蒸鱼',
                requiredIngredients: ['fish', 'green_onion', 'ginger'],
                requiredTools: ['sink', 'cutting_board', 'steamer', 'bowl'],
                steps: [
                    {
                        id: 1,
                        title: '准备食材',
                        description: '将鱼、葱、姜清洗干净',
                        tool: 'sink',
                        actions: ['wash_fish', 'wash_green_onion', 'wash_ginger'],
                        idealHeat: null,
                        idealTime: 30,
                        heatTolerance: 0,
                        timeTolerance: 15,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    },
                    {
                        id: 2,
                        title: '切配菜',
                        description: '将葱切成段，姜切成片和丝',
                        tool: 'cutting_board',
                        actions: ['cut_green_onion', 'cut_ginger'],
                        idealHeat: null,
                        idealTime: 40,
                        heatTolerance: 0,
                        timeTolerance: 20,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 10
                    },
                    {
                        id: 3,
                        title: '腌制',
                        description: '在鱼身上放姜片、葱段，淋上料酒腌制',
                        tool: 'bowl',
                        actions: ['wash_fish'],
                        idealHeat: null,
                        idealTime: 30,
                        heatTolerance: 0,
                        timeTolerance: 15,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    },
                    {
                        id: 4,
                        title: '清蒸',
                        description: '将鱼放入蒸锅中蒸熟',
                        tool: 'steamer',
                        actions: ['wash_fish', 'wash_green_onion', 'wash_ginger'],
                        idealHeat: 'medium',
                        idealTime: 150,
                        heatTolerance: 1,
                        timeTolerance: 30,
                        maxHeatPenalty: 25,
                        maxTimePenalty: 30
                    }
                ],
                creativeVariants: {
                    classic: {
                        name: '清蒸鱼',
                        icon: '🐟',
                        description: '鲜嫩清淡的清蒸鱼',
                        conditions: [
                            { action: 'cut', ingredient: 'green_onion' },
                            { action: 'cut', ingredient: 'ginger' }
                        ],
                        requiredOrder: ['cut_green_onion', 'cut_ginger']
                    }
                }
            },
            shrimp_stir_fry: {
                id: 'shrimp_stir_fry',
                name: '清炒虾仁',
                icon: '🦐',
                description: '鲜嫩可口的清炒虾仁',
                requiredIngredients: ['shrimp', 'green_onion', 'ginger', 'egg'],
                requiredTools: ['sink', 'cutting_board', 'bowl', 'whisk', 'stove'],
                steps: [
                    {
                        id: 1,
                        title: '准备食材',
                        description: '将虾、葱、姜、鸡蛋清洗干净',
                        tool: 'sink',
                        actions: ['wash_shrimp', 'wash_green_onion', 'wash_ginger', 'wash_egg'],
                        idealHeat: null,
                        idealTime: 40,
                        heatTolerance: 0,
                        timeTolerance: 15,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    },
                    {
                        id: 2,
                        title: '切配菜',
                        description: '将葱切成葱花，姜切成末',
                        tool: 'cutting_board',
                        actions: ['cut_green_onion', 'cut_ginger'],
                        idealHeat: null,
                        idealTime: 35,
                        heatTolerance: 0,
                        timeTolerance: 15,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    },
                    {
                        id: 3,
                        title: '调蛋清',
                        description: '将鸡蛋打入碗中，用打蛋器分离蛋清',
                        tool: 'bowl',
                        actions: ['beat_egg'],
                        idealHeat: null,
                        idealTime: 25,
                        heatTolerance: 0,
                        timeTolerance: 10,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    },
                    {
                        id: 4,
                        title: '腌制虾仁',
                        description: '将虾仁放入蛋清中腌制',
                        tool: 'bowl',
                        actions: ['marinate_shrimp'],
                        idealHeat: null,
                        idealTime: 30,
                        heatTolerance: 0,
                        timeTolerance: 12,
                        maxHeatPenalty: 0,
                        maxTimePenalty: 8
                    },
                    {
                        id: 5,
                        title: '炒制',
                        description: '按顺序放入锅中翻炒：虾仁 → 鸡蛋 → 葱 → 姜',
                        tool: 'stove',
                        order: ['shrimp', 'egg', 'green_onion', 'ginger'],
                        idealHeat: 'high',
                        idealTime: 80,
                        heatTolerance: 1,
                        timeTolerance: 20,
                        maxHeatPenalty: 20,
                        maxTimePenalty: 25
                    }
                ],
                creativeVariants: {
                    classic: {
                        name: '清炒虾仁',
                        icon: '🦐',
                        description: '鲜嫩可口的清炒虾仁',
                        conditions: [
                            { action: 'cut', ingredient: 'green_onion' },
                            { action: 'cut', ingredient: 'ginger' },
                            { action: 'beat', ingredient: 'egg' }
                        ],
                        requiredOrder: ['cut_green_onion', 'cut_ginger', 'beat_egg']
                    }
                }
            }
        };
        
        // 高难模式专属菜谱候选单（只包含有烹饪步骤的菜谱）
        this.hardModeRecipes = {
            tomato_egg: this.recipeLibrary.tomato_egg,
            egg_fried_rice: this.recipeLibrary.egg_fried_rice,
            braised_pork: this.recipeLibrary.braised_pork,
            steamed_fish: this.recipeLibrary.steamed_fish,
            shrimp_stir_fry: this.recipeLibrary.shrimp_stir_fry
        };
        
        // 当前使用的菜谱
        this.currentRecipe = null;
        this.requiredIngredients = [];
        this.recipes = {};
        
        // 创造菜谱相关
        this.selectedIcon = '🍳';
        this.selectedIngredients = [];
        this.recipeSteps = [];
        this.savedRecipes = this.loadSavedRecipes();
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.setupDragAndDrop();
        this.setupModeSelection();
        this.setupCreateRecipeEvents();
    }
    
    selectRandomRecipe() {
        let recipeKeys;
        
        // 高难模式：使用专门的菜谱候选单（只包含有烹饪步骤的菜谱）
        if (this.isHardMode) {
            recipeKeys = Object.keys(this.hardModeRecipes);
            console.log(`高难模式：从${recipeKeys.length}个烹饪类菜谱中选择`);
        } else {
            recipeKeys = Object.keys(this.recipeLibrary);
        }
        
        const randomKey = recipeKeys[Math.floor(Math.random() * recipeKeys.length)];
        
        // 高难模式从 hardModeRecipes 中选择，其他模式从 recipeLibrary 中选择
        if (this.isHardMode) {
            this.currentRecipe = this.hardModeRecipes[randomKey];
        } else {
            this.currentRecipe = this.recipeLibrary[randomKey];
        }
        
        this.requiredIngredients = [...this.currentRecipe.requiredIngredients];
        this.recipes = this.currentRecipe.creativeVariants;
        console.log(`随机选择菜谱：${this.currentRecipe.name}`);
    }
    
    loadSavedRecipes() {
        try {
            const saved = localStorage.getItem('cookingGame_recipes');
            return saved ? JSON.parse(saved) : [];
        } catch (e) {
            console.error('加载保存的菜谱失败:', e);
            return [];
        }
    }
    
    saveRecipeToStorage(recipe) {
        try {
            recipe.id = 'custom_' + Date.now();
            recipe.isCustom = true;
            this.savedRecipes.push(recipe);
            localStorage.setItem('cookingGame_recipes', JSON.stringify(this.savedRecipes));
            return recipe.id;
        } catch (e) {
            console.error('保存菜谱失败:', e);
            return null;
        }
    }
    
    deleteRecipeFromStorage(recipeId) {
        try {
            this.savedRecipes = this.savedRecipes.filter(r => r.id !== recipeId);
            localStorage.setItem('cookingGame_recipes', JSON.stringify(this.savedRecipes));
            return true;
        } catch (e) {
            console.error('删除菜谱失败:', e);
            return false;
        }
    }
    
    getCurrentRecipe() {
        return this.currentRecipe;
    }
    
    setupCreateRecipeEvents() {
        // 图标选择
        document.querySelectorAll('.icon-option').forEach(icon => {
            icon.addEventListener('click', (e) => {
                document.querySelectorAll('.icon-option').forEach(i => i.classList.remove('selected'));
                e.currentTarget.classList.add('selected');
                this.selectedIcon = e.currentTarget.dataset.icon;
            });
        });
        
        // 添加步骤按钮
        document.getElementById('add-step-btn').addEventListener('click', () => {
            this.addStep();
        });
        
        // 删除步骤按钮
        document.getElementById('remove-step-btn').addEventListener('click', () => {
            this.removeStep();
        });
        
        // 保存菜谱按钮
        document.getElementById('save-recipe-btn').addEventListener('click', () => {
            this.saveCurrentRecipe();
        });
        
        // 使用菜谱按钮
        document.getElementById('use-recipe-btn').addEventListener('click', () => {
            this.useCurrentRecipe();
        });
        
        // 返回开始按钮
        document.getElementById('back-to-start-btn').addEventListener('click', () => {
            this.goToScreen('start');
        });
    }
    
    initCreateRecipeScreen() {
        // 重置选择状态
        this.selectedIcon = '🍳';
        this.selectedIngredients = [];
        this.recipeSteps = [];
        
        // 重置图标选择
        document.querySelectorAll('.icon-option').forEach(icon => {
            icon.classList.remove('selected');
            if (icon.dataset.icon === this.selectedIcon) {
                icon.classList.add('selected');
            }
        });
        
        // 清空输入框
        document.getElementById('recipe-name').value = '';
        document.getElementById('recipe-description').value = '';
        
        // 渲染食材网格
        this.renderIngredientsGrid();
        
        // 初始化步骤（默认4步）
        // 不再使用exclude概念，简化逻辑
        this.recipeSteps = [
            { tool: 'sink', ingredients: [] },
            { tool: 'cutting_board', ingredients: [] },
            { tool: 'bowl', ingredients: [] },
            { tool: 'stove', ingredients: [] }
        ];
        this.renderSteps();
        
        // 渲染已保存的菜谱
        this.renderSavedRecipes();
    }
    
    renderIngredientsGrid() {
        const grid = document.getElementById('ingredients-grid');
        grid.innerHTML = '';
        
        const availableIngredients = Object.entries(this.allIngredients)
            .filter(([id, _]) => !this.distractorIngredients.includes(id));
        
        availableIngredients.forEach(([id, ingredient]) => {
            const isSelected = this.selectedIngredients.includes(id);
            
            const element = document.createElement('div');
            element.className = `ingredient-option ${isSelected ? 'selected' : ''}`;
            element.dataset.ingredientId = id;
            element.innerHTML = `
                <div class="ingredient-icon">${ingredient.icon}</div>
                <div class="ingredient-name">${ingredient.name}</div>
            `;
            
            element.addEventListener('click', () => {
                this.toggleIngredientSelection(id, element);
            });
            
            grid.appendChild(element);
        });
        
        this.updateIngredientCount();
    }
    
    toggleIngredientSelection(ingredientId, element) {
        const index = this.selectedIngredients.indexOf(ingredientId);
        
        if (index > -1) {
            // 取消选择
            this.selectedIngredients.splice(index, 1);
            element.classList.remove('selected');
        } else {
            // 检查是否超过6种
            if (this.selectedIngredients.length >= 6) {
                this.showErrorWithHint(
                    '最多只能选择6种食材！',
                    '请先取消选择一些食材'
                );
                return;
            }
            // 添加选择
            this.selectedIngredients.push(ingredientId);
            element.classList.add('selected');
        }
        
        this.updateIngredientCount();
        this.updateStepsIngredients();
    }
    
    updateIngredientCount() {
        document.getElementById('ingredient-count').textContent = this.selectedIngredients.length;
    }
    
    updateStepsIngredients() {
        // 当食材选择变化时，更新步骤中的食材选择
        this.renderSteps();
    }
    
    renderSteps() {
        const container = document.getElementById('steps-container');
        container.innerHTML = '';
        
        this.recipeSteps.forEach((step, index) => {
            const stepElement = this.createStepCard(index + 1, step);
            container.appendChild(stepElement);
        });
        
        // 更新按钮状态
        document.getElementById('remove-step-btn').disabled = this.recipeSteps.length <= 4;
        document.getElementById('add-step-btn').disabled = this.recipeSteps.length >= 5;
    }
    
    createStepCard(stepNumber, stepData) {
        const card = document.createElement('div');
        card.className = 'step-card';
        card.dataset.stepIndex = stepNumber - 1;
        
        const toolOptions = Object.entries(this.allTools)
            .map(([id, tool]) => 
                `<option value="${id}" ${stepData.tool === id ? 'selected' : ''}>${tool.icon} ${tool.name}</option>`
            )
            .join('');
        
        let ingredientsHtml = '';
        if (this.selectedIngredients.length > 0) {
            ingredientsHtml = this.selectedIngredients.map(id => {
                const ingredient = this.allIngredients[id];
                const isSelected = stepData.ingredients.includes(id) || 
                    (stepData.exclude && stepData.exclude.includes(id));
                const isExcluded = stepData.exclude && stepData.exclude.includes(id);
                
                let className = 'step-ingredient-tag';
                if (isSelected) {
                    className += isExcluded ? '' : ' selected';
                }
                
                return `
                    <span class="${className}" data-ingredient-id="${id}" data-step-index="${stepNumber - 1}">
                        ${ingredient.icon} ${ingredient.name}
                        ${isExcluded ? '<span class="remove-ingredient">✕</span>' : ''}
                    </span>
                `;
            }).join('');
        } else {
            ingredientsHtml = '<span class="section-hint">请先选择食材</span>';
        }
        
        card.innerHTML = `
            <div class="step-header">
                <div class="step-number">${stepNumber}</div>
                <select class="step-type-select" data-step-index="${stepNumber - 1}">
                    ${toolOptions}
                </select>
            </div>
            <div class="step-content">
                <div class="form-group">
                    <label>选择需要处理的食材：</label>
                    <div class="step-ingredients">
                        ${ingredientsHtml}
                    </div>
                </div>
            </div>
        `;
        
        // 添加工具选择事件
        const toolSelect = card.querySelector('.step-type-select');
        toolSelect.addEventListener('change', (e) => {
            const stepIndex = parseInt(e.target.dataset.stepIndex);
            this.recipeSteps[stepIndex].tool = e.target.value;
        });
        
        // 添加食材选择事件
        card.querySelectorAll('.step-ingredient-tag').forEach(tag => {
            tag.addEventListener('click', (e) => {
                const ingredientId = tag.dataset.ingredientId;
                const stepIndex = parseInt(tag.dataset.stepIndex);
                this.toggleStepIngredient(stepIndex, ingredientId, tag);
            });
        });
        
        return card;
    }
    
    toggleStepIngredient(stepIndex, ingredientId, element) {
        const step = this.recipeSteps[stepIndex];
        
        // 简化逻辑：只有两种状态 - 选中（在ingredients中）和未选中
        if (step.ingredients.includes(ingredientId)) {
            // 从ingredients中移除
            const idx = step.ingredients.indexOf(ingredientId);
            if (idx > -1) step.ingredients.splice(idx, 1);
            element.classList.remove('selected');
            
            // 不再使用exclude概念，避免逻辑混乱
            if (step.exclude) {
                const excludeIdx = step.exclude.indexOf(ingredientId);
                if (excludeIdx > -1) step.exclude.splice(excludeIdx, 1);
            }
        } else {
            // 添加到ingredients
            step.ingredients.push(ingredientId);
            element.classList.add('selected');
            
            // 确保不在exclude中
            if (step.exclude) {
                const excludeIdx = step.exclude.indexOf(ingredientId);
                if (excludeIdx > -1) step.exclude.splice(excludeIdx, 1);
            }
        }
    }
    
    addStep() {
        if (this.recipeSteps.length >= 5) {
            this.showErrorWithHint(
                '最多只能添加5步！',
                '当前步骤数量已达到上限'
            );
            return;
        }
        
        this.recipeSteps.push({
            tool: 'stove',
            ingredients: [],
            exclude: []
        });
        
        this.renderSteps();
        this.showSuccess('已添加新步骤！');
    }
    
    removeStep() {
        if (this.recipeSteps.length <= 4) {
            this.showErrorWithHint(
                '至少需要保留4步！',
                '菜谱必须包含4-5个步骤'
            );
            return;
        }
        
        this.recipeSteps.pop();
        this.renderSteps();
        this.showSuccess('已删除最后一步！');
    }
    
    validateCurrentRecipe() {
        const name = document.getElementById('recipe-name').value.trim();
        
        // 检查名称
        if (!name) {
            this.showErrorWithHint(
                '请输入菜品名称！',
                '菜品名称是必填项，请为你的菜起个名字'
            );
            return false;
        }
        
        // 检查食材数量
        if (this.selectedIngredients.length < 3) {
            this.showErrorWithHint(
                `需要至少选择3种食材！当前只选择了${this.selectedIngredients.length}种`,
                '请点击选择更多食材（至少3种，最多6种）'
            );
            return false;
        }
        
        // 验证已简化：如果用户没有在步骤中选择食材，我们会自动使用所有选择的食材
        // 这样用户体验更加友好
        
        return true;
    }
    
    buildRecipeObject() {
        const name = document.getElementById('recipe-name').value.trim();
        const description = document.getElementById('recipe-description').value.trim() || '用户自定义菜谱';
        
        // 构建steps数组
        const steps = [];
        
        this.recipeSteps.forEach((step, index) => {
            // 确定该步骤需要处理的食材
            // 如果用户没有选择任何食材（最后一步除外），使用所有选择的食材
            let ingredientsToProcess = [...step.ingredients];
            
            // 如果用户没有选择任何食材（且不是最后一步），显示警告但使用所有食材
            if (ingredientsToProcess.length === 0 && index !== this.recipeSteps.length - 1) {
                // 使用所有选择的食材
                ingredientsToProcess = [...this.selectedIngredients];
            }
            
            const stepObj = {
                id: index + 1,
                title: this.getStepTitle(step.tool),
                description: '',
                tool: step.tool,
                actions: [],
                ingredients: ingredientsToProcess // 保存食材列表，供其他方法使用
            };
            
            // 生成actions（即使ingredientsToProcess不为空
            if (ingredientsToProcess.length > 0) {
                stepObj.actions = ingredientsToProcess.map(ingredientId => 
                    `${this.toolActions[step.tool]?.action || '处理'}_${ingredientId}`
                );
            }
            
            // 生成描述
            const toolAction = this.toolActions[step.tool];
            const action = toolAction?.action || '处理';
            
            if (ingredientsToProcess.length > 0) {
                const ingredientNames = ingredientsToProcess.map(id => this.getIngredientName(id)).join('、');
                stepObj.description = `将${ingredientNames}${action}干净`;
            } else {
                stepObj.description = `${action}所有食材`;
            }
            
            // 最后一步（通常是炒菜）需要特殊处理，设置order
            if (index === this.recipeSteps.length - 1) {
                stepObj.order = [...this.selectedIngredients];
                stepObj.title = '炒菜';
                stepObj.description = `按顺序放入锅中炒熟：${this.selectedIngredients.map(id => this.getIngredientName(id)).join(' → ')}`;
                // 最后一步的ingredients应该是所有选择的食材
                stepObj.ingredients = [...this.selectedIngredients];
                stepObj.actions = this.selectedIngredients.map(id => 
                    `${this.toolActions[step.tool]?.action || '处理'}_${id}`
                );
            }
            
            steps.push(stepObj);
        });
        
        // 构建requiredTools（去重，保持顺序）
        const requiredTools = [];
        this.recipeSteps.forEach(step => {
            if (!requiredTools.includes(step.tool)) {
                requiredTools.push(step.tool);
            }
        });
        
        return {
            id: '', // 会在保存时生成
            name: name,
            icon: this.selectedIcon,
            description: description,
            requiredIngredients: [...this.selectedIngredients],
            requiredTools: requiredTools,
            steps: steps,
            creativeVariants: {
                classic: {
                    name: name,
                    icon: this.selectedIcon,
                    description: description,
                    conditions: this.buildConditions(steps),
                    requiredOrder: this.buildRequiredOrder(steps)
                }
            }
        };
    }
    
    getStepTitle(toolId) {
        const toolAction = this.toolActions[toolId];
        const action = toolAction?.action || '处理';
        
        const titles = {
            sink: '准备食材',
            cutting_board: '切菜',
            bowl: '打鸡蛋/搅拌',
            stove: '炒菜',
            rice_cooker: '煮饭',
            steamer: '清蒸',
            pressure_cooker: '炖煮',
            whisk: '打发',
            blender: '搅拌',
            grater: '擦丝'
        };
        
        return titles[toolId] || `${action}食材`;
    }
    
    getStepDescription(step) {
        const toolAction = this.toolActions[step.tool];
        const action = toolAction?.action || '处理';
        
        if (step.ingredients.length > 0) {
            const ingredientNames = step.ingredients.map(id => this.getIngredientName(id)).join('、');
            return `将${ingredientNames}${action}干净`;
        }
        
        if (step.exclude && step.exclude.length > 0) {
            const excludedNames = step.exclude.map(id => this.getIngredientName(id)).join('、');
            return `${action}食材（${excludedNames}不需要）`;
        }
        
        return `${action}所有食材`;
    }
    
    buildConditions(steps) {
        const conditions = [];
        
        steps.forEach(step => {
            const action = this.toolActions[step.tool]?.action;
            if (action && step.ingredients) {
                step.ingredients.forEach(ingredientId => {
                    conditions.push({
                        action: action,
                        ingredient: ingredientId
                    });
                });
            }
        });
        
        return conditions;
    }
    
    buildRequiredOrder(steps) {
        const order = [];
        
        steps.forEach(step => {
            const action = this.toolActions[step.tool]?.action;
            if (action && step.ingredients) {
                step.ingredients.forEach(ingredientId => {
                    order.push(`${action}_${ingredientId}`);
                });
            }
        });
        
        return order;
    }
    
    saveCurrentRecipe() {
        if (!this.validateCurrentRecipe()) {
            return;
        }
        
        const recipe = this.buildRecipeObject();
        const recipeId = this.saveRecipeToStorage(recipe);
        
        if (recipeId) {
            this.showSuccess(`✅ 菜谱"${recipe.name}"已保存！`);
            this.renderSavedRecipes();
        } else {
            this.showErrorWithHint(
                '保存失败！',
                '请检查浏览器存储权限'
            );
        }
    }
    
    useCurrentRecipe() {
        if (!this.validateCurrentRecipe()) {
            return;
        }
        
        const recipe = this.buildRecipeObject();
        recipe.id = 'temp_' + Date.now();
        recipe.isCustom = true;
        
        this.currentRecipe = recipe;
        this.requiredIngredients = [...recipe.requiredIngredients];
        this.recipes = recipe.creativeVariants;
        
        this.goToScreen('supermarket');
        this.showSuccess(`开始制作"${recipe.name}"！`);
    }
    
    renderSavedRecipes() {
        const container = document.getElementById('saved-recipes');
        
        if (this.savedRecipes.length === 0) {
            container.innerHTML = '<p class="no-recipes">还没有保存的菜谱</p>';
            return;
        }
        
        container.innerHTML = '';
        
        this.savedRecipes.forEach(recipe => {
            const card = document.createElement('div');
            card.className = 'saved-recipe-card';
            card.dataset.recipeId = recipe.id;
            
            card.innerHTML = `
                <button class="delete-recipe-btn" data-recipe-id="${recipe.id}">✕</button>
                <div class="saved-recipe-header">
                    <span class="saved-recipe-icon">${recipe.icon}</span>
                    <span class="saved-recipe-name">${recipe.name}</span>
                </div>
                <div class="saved-recipe-description">${recipe.description}</div>
                <div class="saved-recipe-stats">
                    <span>🥗 ${recipe.requiredIngredients.length}种食材</span>
                    <span>📋 ${recipe.steps.length}个步骤</span>
                </div>
            `;
            
            // 点击卡片使用菜谱
            card.addEventListener('click', (e) => {
                if (!e.target.classList.contains('delete-recipe-btn')) {
                    this.useSavedRecipe(recipe);
                }
            });
            
            // 点击删除按钮删除菜谱
            const deleteBtn = card.querySelector('.delete-recipe-btn');
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (confirm(`确定要删除菜谱"${recipe.name}"吗？`)) {
                    this.deleteRecipeFromStorage(recipe.id);
                    this.renderSavedRecipes();
                    this.showSuccess(`已删除菜谱"${recipe.name}"`);
                }
            });
            
            container.appendChild(card);
        });
    }
    
    useSavedRecipe(recipe) {
        this.currentRecipe = recipe;
        this.requiredIngredients = [...recipe.requiredIngredients];
        this.recipes = recipe.creativeVariants;
        
        this.goToScreen('supermarket');
        this.showSuccess(`开始制作"${recipe.name}"！`);
    }
    
    getIngredientName(ingredientId) {
        return this.allIngredients[ingredientId]?.name || ingredientId;
    }
    
    getIngredientIcon(ingredientId) {
        return this.allIngredients[ingredientId]?.icon || '🍽️';
    }
    
    getToolName(toolId) {
        return this.allTools[toolId]?.name || toolId;
    }
    
    getToolIcon(toolId) {
        return this.allTools[toolId]?.icon || '🔧';
    }
    
    setupModeSelection() {
        document.querySelectorAll('.mode-option').forEach(option => {
            option.addEventListener('click', (e) => {
                const mode = e.currentTarget.dataset.mode;
                this.selectMode(mode, e.currentTarget);
            });
        });
    }
    
    selectMode(mode, element) {
        document.querySelectorAll('.mode-option').forEach(opt => {
            opt.classList.remove('selected');
        });
        element.classList.add('selected');
        this.gameMode = mode;
        this.isHardMode = mode === 'hard';
        
        let modeName = '';
        switch (mode) {
            case 'normal':
                modeName = '经典模式';
                break;
            case 'creative':
                modeName = '创意模式';
                break;
            case 'customer':
                modeName = '顾客模式';
                break;
            case 'create-recipe':
                modeName = '创造菜谱模式';
                break;
            case 'hard':
                modeName = '高难模式';
                break;
            default:
                modeName = '未知模式';
        }
        this.showSuccess(`已选择${modeName}`);
    }
    
    setupEventListeners() {
        // 开始按钮
        document.getElementById('start-btn').addEventListener('click', () => {
            if (this.gameMode === 'create-recipe') {
                this.goToScreen('create-recipe');
            } else if (this.gameMode === 'customer') {
                this.initCustomerMode();
            } else {
                this.selectRandomRecipe();
                this.goToScreen('supermarket');
            }
        });
        
        // 接受订单按钮
        document.getElementById('accept-order-btn').addEventListener('click', () => {
            this.goToScreen('supermarket');
        });
        
        // 结账按钮
        document.getElementById('checkout-btn').addEventListener('click', () => {
            if (this.canCheckout()) {
                this.goToScreen('kitchen');
            }
        });
        
        // 上菜按钮
        document.getElementById('serve-btn').addEventListener('click', () => {
            if (this.dishServed) {
                // 检查顾客模式的必须使用工具要求
                if (this.gameMode === 'customer') {
                    const unmetRequirements = this.checkMustUseRequirements();
                    if (unmetRequirements.length > 0) {
                        this.failGame(`你没有满足顾客的要求：${unmetRequirements.join('、')}`);
                        return;
                    }
                }
                this.goToScreen('finish');
            }
        });
        
        // 重新开始按钮
        document.getElementById('restart-btn').addEventListener('click', () => {
            this.resetGame();
            this.goToScreen('start');
        });
        
        // 失败界面重新开始按钮
        document.getElementById('fail-restart-btn').addEventListener('click', () => {
            this.resetGame();
            this.goToScreen('start');
        });
        
        // 停止游戏按钮
        const stopButtons = ['stop-game-btn', 'stop-game-btn-kitchen', 'stop-game-btn-serving'];
        stopButtons.forEach(btnId => {
            const btn = document.getElementById(btnId);
            if (btn) {
                btn.addEventListener('click', () => {
                    if (confirm('确定要停止游戏吗？所有进度将丢失。')) {
                        this.resetGame();
                        this.goToScreen('start');
                    }
                });
            }
        });
        
        // 工具选择
        document.querySelectorAll('.tool').forEach(tool => {
            tool.addEventListener('click', (e) => {
                this.selectTool(e.currentTarget);
            });
        });
    }
    
    setupDragAndDrop() {
        this.initSupermarketItems();
        
        const cart = document.getElementById('cart');
        
        cart.addEventListener('dragover', (e) => {
            e.preventDefault();
            cart.classList.add('drag-over');
        });
        
        cart.addEventListener('dragleave', (e) => {
            e.preventDefault();
            cart.classList.remove('drag-over');
        });
        
        cart.addEventListener('drop', (e) => {
            e.preventDefault();
            cart.classList.remove('drag-over');
            
            const itemId = e.dataTransfer.getData('text/plain');
            const itemElement = document.querySelector(`[data-item-id="${itemId}"]`);
            
            if (itemElement) {
                this.addToCart(itemElement);
            }
        });
        
        const workspace = document.getElementById('workspace');
        
        workspace.addEventListener('dragover', (e) => {
            e.preventDefault();
            workspace.classList.add('drag-over');
        });
        
        workspace.addEventListener('dragleave', (e) => {
            e.preventDefault();
            workspace.classList.remove('drag-over');
        });
        
        workspace.addEventListener('drop', (e) => {
            e.preventDefault();
            workspace.classList.remove('drag-over');
            
            const ingredientId = e.dataTransfer.getData('text/plain');
            const ingredientElement = document.querySelector(`[data-ingredient-id="${ingredientId}"]`);
            
            if (ingredientElement && this.selectedTool) {
                this.processIngredient(ingredientElement, this.selectedTool);
            } else if (!this.selectedTool) {
                this.showErrorWithHint(
                    '请先选择一个厨房工具！',
                    '点击左侧的厨房工具（洗菜池、砧板、碗、炉灶）进行选择'
                );
                this.subtractScore(5, '未选择工具');
            }
        });
        
        this.setupServingDragDrop();
    }
    
    initSupermarketItems() {
        const shelves = document.getElementById('shelves');
        shelves.innerHTML = '';
        
        if (!this.currentRecipe) {
            this.selectRandomRecipe();
        }
        
        const items = [];
        
        // 添加菜谱必需的食材
        this.currentRecipe.requiredIngredients.forEach(ingredientId => {
            const ingredient = this.allIngredients[ingredientId];
            if (ingredient) {
                items.push({
                    id: ingredientId,
                    name: ingredient.name,
                    icon: ingredient.icon,
                    isRequired: true
                });
            }
        });
        
        // 添加干扰食材（从distractorIngredients中选择，且不是必需食材）
        this.distractorIngredients.forEach(ingredientId => {
            if (!this.currentRecipe.requiredIngredients.includes(ingredientId)) {
                const ingredient = this.allIngredients[ingredientId];
                if (ingredient) {
                    items.push({
                        id: ingredientId,
                        name: ingredient.name,
                        icon: ingredient.icon,
                        isRequired: false
                    });
                }
            }
        });
        
        // 随机打乱顺序
        items.sort(() => Math.random() - 0.5);
        
        items.forEach(item => {
            const itemElement = document.createElement('div');
            itemElement.className = 'item draggable';
            itemElement.draggable = true;
            itemElement.dataset.itemId = item.id;
            itemElement.dataset.isRequired = item.isRequired;
            itemElement.innerHTML = `
                <div class="item-icon">${item.icon}</div>
                <div class="item-name">${item.name}</div>
            `;
            
            itemElement.addEventListener('dragstart', (e) => {
                e.target.classList.add('dragging');
                e.dataTransfer.setData('text/plain', item.id);
            });
            
            itemElement.addEventListener('dragend', (e) => {
                e.target.classList.remove('dragging');
            });
            
            shelves.appendChild(itemElement);
        });
    }
    
    addToCart(itemElement) {
        const itemId = itemElement.dataset.itemId;
        const isRequired = itemElement.dataset.isRequired === 'true';
        const itemName = itemElement.querySelector('.item-name').textContent;
        const itemHtml = itemElement.innerHTML;
        
        if (this.purchasedItems.includes(itemId)) {
            this.showErrorWithHint(
                '这个物品已经在购物篮里了！',
                '你已经购买过 ' + itemName + ' 了'
            );
            this.subtractScore(3, '重复购买');
            return;
        }
        
        if (!isRequired) {
            const requiredNames = this.currentRecipe.requiredIngredients.map(id => this.getIngredientName(id)).join('、');
            this.showErrorWithHint(
                '选错了！"' + itemName + '"不是今天需要的食材！',
                `今天需要购买：${requiredNames}（这是制作${this.currentRecipe.name}必需的食材）`
            );
            this.subtractScore(5, '购买错误食材');
            return;
        }
        
        this.purchasedItems.push(itemId);
        itemElement.remove();
        
        const cartItems = document.getElementById('cart-items');
        const cartItem = document.createElement('div');
        cartItem.className = 'cart-item';
        cartItem.dataset.itemId = itemId;
        
        cartItem.innerHTML = `
            <div class="cart-item-content">
                ${itemHtml}
            </div>
            <button class="remove-btn" title="点击移除" data-item-id="${itemId}">✕</button>
        `;
        
        const removeBtn = cartItem.querySelector('.remove-btn');
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.removeFromCart(itemId, cartItem, itemHtml);
        });
        
        cartItems.appendChild(cartItem);
        this.updateShoppingProgress();
        this.addScore(5, '购买正确食材');
        this.showSuccess('✅ 已将 ' + itemName + ' 放入购物篮！\n💡 点击物品旁的 ✕ 按钮可移除');
        this.updateCheckoutButton();
    }
    
    removeFromCart(itemId, cartItem, itemHtml) {
        const index = this.purchasedItems.indexOf(itemId);
        if (index > -1) {
            this.purchasedItems.splice(index, 1);
        }
        
        cartItem.remove();
        
        const shelves = document.getElementById('shelves');
        const itemElement = document.createElement('div');
        itemElement.className = 'item draggable';
        itemElement.draggable = true;
        itemElement.dataset.itemId = itemId;
        
        const isRequired = this.requiredIngredients.includes(itemId);
        itemElement.dataset.isRequired = isRequired;
        itemElement.innerHTML = itemHtml;
        
        itemElement.addEventListener('dragstart', (e) => {
            e.target.classList.add('dragging');
            e.dataTransfer.setData('text/plain', itemId);
        });
        
        itemElement.addEventListener('dragend', (e) => {
            e.target.classList.remove('dragging');
        });
        
        shelves.appendChild(itemElement);
        this.updateShoppingProgress();
        this.updateCheckoutButton();
        this.subtractScore(3, '移除已购食材');
        
        const itemName = itemElement.querySelector('.item-name').textContent;
        this.showSuccess('🔄 已将 ' + itemName + ' 放回货架，可以重新选择了！');
    }
    
    updateShoppingProgress() {
        const purchasedRequired = this.purchasedItems.filter(item => 
            this.requiredIngredients.includes(item)
        ).length;
        
        document.getElementById('purchased-count').textContent = purchasedRequired;
        
        const shoppingList = document.getElementById('shopping-list');
        let listHtml = '需要购买：';
        
        this.requiredIngredients.forEach((ingredient, index) => {
            const ingredientName = this.getIngredientName(ingredient);
            const isPurchased = this.purchasedItems.includes(ingredient);
            
            if (index > 0) {
                listHtml += '、';
            }
            
            if (isPurchased) {
                listHtml += `<span class="highlight" style="text-decoration: line-through; color: #22c55e;">${ingredientName}</span>`;
            } else {
                listHtml += `<span class="highlight">${ingredientName}</span>`;
            }
        });
        
        shoppingList.innerHTML = listHtml;
    }
    
    canCheckout() {
        const purchasedRequired = this.purchasedItems.filter(item => 
            this.requiredIngredients.includes(item)
        ).length;
        
        return purchasedRequired >= this.requiredIngredients.length;
    }
    
    updateCheckoutButton() {
        const checkoutBtn = document.getElementById('checkout-btn');
        checkoutBtn.disabled = !this.canCheckout();
    }
    
    goToScreen(screenName) {
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });
        
        const targetScreen = document.getElementById(screenName + '-screen');
        if (targetScreen) {
            targetScreen.classList.add('active');
            this.currentScreen = screenName;
        }
        
        if (screenName === 'supermarket') {
            this.initSupermarketItems();
            this.updateShoppingProgress();
            this.updateCheckoutButton();
        }
        
        if (screenName === 'kitchen') {
            this.initKitchenScene();
        }
        
        if (screenName === 'serving') {
            this.initServingScene();
        }
        
        if (screenName === 'finish') {
            this.showFinalResults();
        }
        
        if (screenName === 'create-recipe') {
            this.initCreateRecipeScreen();
        }
        
        if (screenName === 'cooking-control') {
            this.initCookingControlScene();
        }
    }
    
    initKitchenScene() {
        this.ingredients = [];
        const ingredientsDiv = document.getElementById('ingredients');
        ingredientsDiv.innerHTML = '';
        
        this.requiredIngredients.forEach(ingredientId => {
            const ingredientName = this.getIngredientName(ingredientId);
            const ingredientIcon = this.getIngredientIcon(ingredientId);
            
            const ingredient = {
                id: ingredientId,
                name: ingredientName,
                icon: ingredientIcon,
                state: 'raw'
            };
            
            this.ingredients.push(ingredient);
            
            const ingredientElement = document.createElement('div');
            ingredientElement.className = 'item draggable ingredient-item';
            ingredientElement.draggable = true;
            ingredientElement.dataset.ingredientId = ingredientId;
            ingredientElement.innerHTML = `
                <div class="item-icon">${ingredientIcon}</div>
                <div class="item-name">${ingredientName}</div>
            `;
            
            ingredientElement.addEventListener('dragstart', (e) => {
                e.target.classList.add('dragging');
                e.dataTransfer.setData('text/plain', ingredientId);
            });
            
            ingredientElement.addEventListener('dragend', (e) => {
                e.target.classList.remove('dragging');
            });
            
            ingredientsDiv.appendChild(ingredientElement);
        });
        
        // 根据当前菜谱动态显示厨具
        this.updateToolsDisplay();
        
        this.currentStep = 1;
        this.completedSteps = [];
        this.operationHistory = [];
        this.stirFryOrder = [];
        
        // 高难模式初始化
        this.currentHeat = null;
        this.isCooking = false;
        this.cookingElapsedTime = 0;
        this.stepCookingRecords = [];
        
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        
        this.updateRecipePanel();
        
        this.selectedTool = null;
        document.querySelectorAll('.tool').forEach(tool => {
            tool.classList.remove('selected');
        });
        
        // 高难模式UI设置
        this.setupHardModeUI();
        
        // 高难模式：检查当前步骤是否需要烹饪控制
        if (this.isHardMode && this.currentRecipe) {
            const currentStepIndex = this.currentStep - 1;
            if (currentStepIndex >= 0 && currentStepIndex < this.currentRecipe.steps.length) {
                const currentStep = this.currentRecipe.steps[currentStepIndex];
                
                // 如果当前步骤需要烹饪控制，直接跳转到烹饪控制场景
                if (currentStep.idealHeat !== null) {
                    this.showSuccess('进入烹饪控制界面！');
                    setTimeout(() => {
                        this.goToScreen('cooking-control');
                    }, 1000);
                    return;
                }
            }
        }
    }
    
    setupHardModeUI() {
        const heatControl = document.getElementById('heat-control');
        const cookingControl = document.getElementById('cooking-control');
        const idealCookingInfo = document.getElementById('ideal-cooking-info');
        
        if (!this.isHardMode) {
            if (heatControl) heatControl.style.display = 'none';
            if (cookingControl) cookingControl.style.display = 'none';
            if (idealCookingInfo) idealCookingInfo.style.display = 'none';
            return;
        }
        
        // 显示高难模式UI
        if (heatControl) heatControl.style.display = 'block';
        if (cookingControl) cookingControl.style.display = 'block';
        if (idealCookingInfo) idealCookingInfo.style.display = 'block';
        
        // 重置火候按钮状态
        document.querySelectorAll('.heat-btn').forEach(btn => {
            btn.classList.remove('selected');
        });
        
        // 更新当前火候显示
        this.updateCurrentHeatDisplay();
        
        // 更新计时器显示
        this.updateTimerDisplay(0);
        
        // 更新当前步骤的理想条件
        this.updateIdealCookingInfo();
        
        // 设置按钮状态
        const startBtn = document.getElementById('start-cooking-btn');
        const endBtn = document.getElementById('end-cooking-btn');
        if (startBtn) startBtn.disabled = false;
        if (endBtn) endBtn.disabled = true;
        
        // 设置火候按钮事件监听
        this.setupHeatControlEvents();
        
        // 设置烹饪控制按钮事件监听
        this.setupCookingControlEvents();
    }
    
    setupHeatControlEvents() {
        document.querySelectorAll('.heat-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const heat = e.currentTarget.dataset.heat;
                this.selectHeat(heat, e.currentTarget);
            });
        });
    }
    
    setupCookingControlEvents() {
        const startBtn = document.getElementById('start-cooking-btn');
        const endBtn = document.getElementById('end-cooking-btn');
        
        if (startBtn) {
            startBtn.addEventListener('click', () => {
                this.startCooking();
            });
        }
        
        if (endBtn) {
            endBtn.addEventListener('click', () => {
                this.endCooking();
            });
        }
    }
    
    selectHeat(heat, element) {
        document.querySelectorAll('.heat-btn').forEach(btn => {
            btn.classList.remove('selected');
        });
        element.classList.add('selected');
        this.currentHeat = heat;
        
        this.updateCurrentHeatDisplay();
        this.showSuccess(`已选择${this.getHeatName(heat)}`);
    }
    
    getHeatName(heat) {
        const heatNames = {
            'low': '低火',
            'medium': '中火',
            'high': '高火'
        };
        return heatNames[heat] || '未知';
    }
    
    updateCurrentHeatDisplay() {
        const display = document.getElementById('current-heat-display');
        if (display) {
            if (this.currentHeat) {
                display.textContent = this.getHeatName(this.currentHeat);
            } else {
                display.textContent = '未设置';
            }
        }
    }
    
    updateTimerDisplay(seconds) {
        const minutesEl = document.getElementById('timer-minutes');
        const secondsEl = document.getElementById('timer-seconds');
        
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        
        if (minutesEl) minutesEl.textContent = mins.toString().padStart(2, '0');
        if (secondsEl) secondsEl.textContent = secs.toString().padStart(2, '0');
    }
    
    updateIdealCookingInfo() {
        if (!this.currentRecipe || !this.isHardMode) return;
        
        const stepIndex = this.currentStep - 1;
        if (stepIndex >= this.currentRecipe.steps.length) return;
        
        const step = this.currentRecipe.steps[stepIndex];
        const heatDisplay = document.getElementById('ideal-heat-display');
        const timeDisplay = document.getElementById('ideal-time-display');
        const targetTimeDisplay = document.getElementById('target-time-display');
        
        if (step.idealHeat) {
            if (heatDisplay) heatDisplay.textContent = this.getHeatName(step.idealHeat);
        } else {
            if (heatDisplay) heatDisplay.textContent = '无需控制';
        }
        
        if (timeDisplay) timeDisplay.textContent = `${step.idealTime}秒`;
        
        if (targetTimeDisplay) {
            const mins = Math.floor(step.idealTime / 60);
            const secs = step.idealTime % 60;
            targetTimeDisplay.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        }
    }
    
    startCooking() {
        if (this.isCooking) return;
        
        // 检查是否选择了工具
        if (!this.selectedTool) {
            this.showErrorWithHint(
                '请先选择一个厨房工具！',
                '在高难模式中，需要先选择工具才能开始烹饪'
            );
            return;
        }
        
        // 检查是否需要选择火候
        const stepIndex = this.currentStep - 1;
        const step = this.currentRecipe.steps[stepIndex];
        
        if (step.idealHeat && !this.currentHeat) {
            this.showErrorWithHint(
                '请先选择火候！',
                `当前步骤需要使用${this.getHeatName(step.idealHeat)}，请点击火候按钮进行选择`
            );
            return;
        }
        
        this.isCooking = true;
        this.cookingStartTime = Date.now();
        
        const startBtn = document.getElementById('start-cooking-btn');
        const endBtn = document.getElementById('end-cooking-btn');
        
        if (startBtn) startBtn.disabled = true;
        if (endBtn) endBtn.disabled = false;
        
        // 启动计时器
        this.timerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - this.cookingStartTime) / 1000);
            this.cookingElapsedTime = elapsed;
            this.updateTimerDisplay(elapsed);
        }, 1000);
        
        this.showSuccess('烹饪已开始！请注意控制时间和火候。');
    }
    
    endCooking() {
        if (!this.isCooking) return;
        
        this.isCooking = false;
        
        // 停止计时器
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        
        const startBtn = document.getElementById('start-cooking-btn');
        const endBtn = document.getElementById('end-cooking-btn');
        
        if (startBtn) startBtn.disabled = false;
        if (endBtn) endBtn.disabled = true;
        
        // 记录烹饪数据
        const stepIndex = this.currentStep - 1;
        const step = this.currentRecipe.steps[stepIndex];
        
        const cookingRecord = {
            stepId: this.currentStep,
            selectedHeat: this.currentHeat,
            actualTime: this.cookingElapsedTime,
            idealHeat: step.idealHeat,
            idealTime: step.idealTime,
            heatPenalty: 0,
            timePenalty: 0
        };
        
        // 计算扣分
        if (step.idealHeat && this.currentHeat !== step.idealHeat) {
            const heatDiff = this.getHeatDifference(this.currentHeat, step.idealHeat);
            if (heatDiff > step.heatTolerance) {
                cookingRecord.heatPenalty = Math.min(step.maxHeatPenalty, heatDiff * 10);
            }
        }
        
        const timeDiff = Math.abs(this.cookingElapsedTime - step.idealTime);
        if (timeDiff > step.timeTolerance) {
            const excessTime = timeDiff - step.timeTolerance;
            cookingRecord.timePenalty = Math.min(step.maxTimePenalty, Math.floor(excessTime / 5) * 2);
        }
        
        this.stepCookingRecords.push(cookingRecord);
        
        // 应用扣分
        if (cookingRecord.heatPenalty > 0) {
            this.subtractScore(cookingRecord.heatPenalty, '火候控制不当');
            this.showErrorWithHint(
                `火候控制不当！扣${cookingRecord.heatPenalty}分`,
                `理想火候是${this.getHeatName(step.idealHeat)}，你使用了${this.getHeatName(this.currentHeat)}`
            );
        }
        
        if (cookingRecord.timePenalty > 0) {
            this.subtractScore(cookingRecord.timePenalty, '时间控制不当');
            this.showErrorWithHint(
                `时间控制不当！扣${cookingRecord.timePenalty}分`,
                `理想时间是${step.idealTime}秒，你用了${this.cookingElapsedTime}秒`
            );
        }
        
        if (cookingRecord.heatPenalty === 0 && cookingRecord.timePenalty === 0) {
            this.addScore(5, '烹饪控制完美');
            this.showSuccess('🎉 烹饪控制完美！火候和时间都恰到好处！');
        }
    }
    
    getHeatDifference(heat1, heat2) {
        const heatValues = {
            'low': 1,
            'medium': 2,
            'high': 3
        };
        
        const val1 = heatValues[heat1] || 0;
        const val2 = heatValues[heat2] || 0;
        
        return Math.abs(val1 - val2);
    }
    
    // 烹饪控制场景初始化方法
    initCookingControlScene() {
        // 重置高难模式状态
        this.currentHeat = 'medium'; // 默认选择中火
        this.isCooking = false;
        this.cookingElapsedTime = 0;
        
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        
        // 获取当前步骤配置
        const stepIndex = this.currentStep - 1;
        const step = this.currentRecipe.steps[stepIndex];
        
        // 更新菜谱信息显示
        const dishIcon = document.getElementById('cooking-dish-icon');
        const dishName = document.getElementById('cooking-dish-name');
        const stepTitle = document.getElementById('cooking-step-title');
        const stepDescription = document.getElementById('cooking-step-description');
        
        if (dishIcon) dishIcon.textContent = this.currentRecipe.icon;
        if (dishName) dishName.textContent = this.currentRecipe.name;
        if (stepTitle) stepTitle.textContent = step.title;
        if (stepDescription) stepDescription.textContent = step.description;
        
        // 更新理想烹饪条件显示
        const idealHeat = document.getElementById('cooking-ideal-heat');
        const idealTime = document.getElementById('cooking-ideal-time');
        const heatTolerance = document.getElementById('cooking-heat-tolerance');
        const timeTolerance = document.getElementById('cooking-time-tolerance');
        const targetTime = document.getElementById('cooking-target-time');
        
        if (idealHeat) idealHeat.textContent = this.getHeatName(step.idealHeat);
        if (idealTime) idealTime.textContent = `${step.idealTime}秒`;
        if (heatTolerance) heatTolerance.textContent = `±${step.heatTolerance}档`;
        if (timeTolerance) timeTolerance.textContent = `±${step.timeTolerance}秒`;
        
        if (targetTime) {
            const mins = Math.floor(step.idealTime / 60);
            const secs = step.idealTime % 60;
            targetTime.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        }
        
        // 重置计时器显示
        const timerMinutes = document.getElementById('cooking-timer-minutes');
        const timerSeconds = document.getElementById('cooking-timer-seconds');
        
        if (timerMinutes) timerMinutes.textContent = '00';
        if (timerSeconds) timerSeconds.textContent = '00';
        
        // 更新状态面板
        this.updateCookingStatusPanel();
        
        // 设置火候按钮默认选中状态
        const heatButtons = document.querySelectorAll('.cooking-heat-btn');
        heatButtons.forEach(btn => {
            btn.classList.remove('selected');
            if (btn.dataset.heat === this.currentHeat) {
                btn.classList.add('selected');
            }
        });
        
        // 更新当前火候显示
        const currentHeatDisplay = document.getElementById('cooking-current-heat');
        if (currentHeatDisplay) currentHeatDisplay.textContent = this.getHeatName(this.currentHeat);
        
        // 重置按钮状态
        const startBtn = document.getElementById('cooking-start-btn');
        const endBtn = document.getElementById('cooking-end-btn');
        
        if (startBtn) startBtn.disabled = false;
        if (endBtn) endBtn.disabled = true;
        
        // 隐藏评分结算面板
        const scorePanel = document.getElementById('cooking-score-panel');
        if (scorePanel) scorePanel.style.display = 'none';
        
        // 设置事件监听
        this.setupCookingControlSceneEvents();
    }
    
    // 设置烹饪控制场景的事件监听
    setupCookingControlSceneEvents() {
        // 火候按钮点击事件
        const heatButtons = document.querySelectorAll('.cooking-heat-btn');
        heatButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const heat = e.currentTarget.dataset.heat;
                this.selectCookingHeat(heat, e.currentTarget);
            });
        });
        
        // 开始烹饪按钮
        const startBtn = document.getElementById('cooking-start-btn');
        if (startBtn) {
            startBtn.addEventListener('click', () => {
                this.startCookingControl();
            });
        }
        
        // 结束烹饪按钮
        const endBtn = document.getElementById('cooking-end-btn');
        if (endBtn) {
            endBtn.addEventListener('click', () => {
                this.endCookingControl();
            });
        }
        
        // 进入装盘按钮
        const continueBtn = document.getElementById('continue-to-serving-btn');
        if (continueBtn) {
            continueBtn.addEventListener('click', () => {
                this.handleCookingControlComplete();
            });
        }
    }
    
    // 处理烹饪控制场景完成
    handleCookingControlComplete() {
        const totalSteps = this.currentRecipe.steps.length;
        
        // 检查当前步骤是否已经标记为完成
        if (!this.completedSteps.includes(this.currentStep)) {
            this.completedSteps.push(this.currentStep);
        }
        
        // 检查是否还有下一步
        if (this.currentStep >= totalSteps) {
            // 所有步骤完成，跳转到装盘场景
            this.showSuccess('烹饪完成！准备装盘上桌！');
            setTimeout(() => {
                this.goToScreen('serving');
            }, 1500);
            return;
        }
        
        // 检查下一步是否需要烹饪控制
        const nextStepIndex = this.currentStep;
        const nextStep = this.currentRecipe.steps[nextStepIndex];
        
        if (nextStep.idealHeat !== null) {
            // 下一步也需要烹饪控制，进入下一步，然后跳转到烹饪控制场景
            this.currentStep++;
            this.stirFryOrder = [];
            this.updateRecipeSteps();
            
            this.showSuccess(`步骤 ${this.currentStep - 1} 完成！进入下一个烹饪步骤。`);
            setTimeout(() => {
                this.goToScreen('cooking-control');
            }, 1500);
        } else {
            // 下一步不需要烹饪控制，这意味着还有其他步骤
            // 但高难模式中，只有准备步骤（idealHeat = null）和烹饪步骤（idealHeat != null）
            // 准备步骤应该在厨房场景中完成，烹饪步骤在烹饪控制场景中完成
            // 所以如果下一步不是烹饪步骤，说明流程有问题，或者已经完成了所有烹饪步骤
            
            // 检查是否还有其他烹饪步骤
            let hasMoreCookingSteps = false;
            for (let i = nextStepIndex; i < totalSteps; i++) {
                if (this.currentRecipe.steps[i].idealHeat !== null) {
                    hasMoreCookingSteps = true;
                    break;
                }
            }
            
            if (hasMoreCookingSteps) {
                // 还有其他烹饪步骤，但被准备步骤隔开了
                // 这种情况比较复杂，需要先回到厨房场景完成准备步骤
                // 但为了简化流程，我们直接继续
                this.currentStep++;
                this.stirFryOrder = [];
                this.updateRecipeSteps();
                
                this.showSuccess(`步骤 ${this.currentStep - 1} 完成！进入下一步。`);
                setTimeout(() => {
                    this.goToScreen('cooking-control');
                }, 1500);
            } else {
                // 没有更多烹饪步骤了，跳转到装盘场景
                this.showSuccess('烹饪完成！准备装盘上桌！');
                setTimeout(() => {
                    this.goToScreen('serving');
                }, 1500);
            }
        }
    }
    
    // 选择烹饪控制场景的火候
    selectCookingHeat(heat, element) {
        document.querySelectorAll('.cooking-heat-btn').forEach(btn => {
            btn.classList.remove('selected');
        });
        element.classList.add('selected');
        this.currentHeat = heat;
        
        // 更新当前火候显示
        const currentHeatDisplay = document.getElementById('cooking-current-heat');
        if (currentHeatDisplay) currentHeatDisplay.textContent = this.getHeatName(heat);
        
        // 更新状态面板
        this.updateCookingStatusPanel();
        
        this.showSuccess(`已选择${this.getHeatName(heat)}`);
    }
    
    // 更新烹饪控制场景的状态面板
    updateCookingStatusPanel() {
        const statusText = document.getElementById('cooking-status-text');
        const statusHeat = document.getElementById('cooking-status-heat');
        const statusTime = document.getElementById('cooking-status-time');
        const statusDiff = document.getElementById('cooking-status-diff');
        
        if (statusText) {
            statusText.textContent = this.isCooking ? '烹饪中...' : '准备就绪';
        }
        
        if (statusHeat) {
            statusHeat.textContent = this.getHeatName(this.currentHeat);
        }
        
        if (statusTime) {
            const mins = Math.floor(this.cookingElapsedTime / 60);
            const secs = this.cookingElapsedTime % 60;
            statusTime.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        }
        
        if (statusDiff) {
            if (this.isCooking && this.currentRecipe) {
                const stepIndex = this.currentStep - 1;
                const step = this.currentRecipe.steps[stepIndex];
                const timeDiff = this.cookingElapsedTime - step.idealTime;
                
                if (timeDiff < 0) {
                    statusDiff.textContent = `提前 ${Math.abs(timeDiff)} 秒`;
                } else if (timeDiff > 0) {
                    statusDiff.textContent = `超时 ${timeDiff} 秒`;
                } else {
                    statusDiff.textContent = '刚好';
                }
            } else {
                statusDiff.textContent = '--';
            }
        }
    }
    
    // 开始烹饪控制
    startCookingControl() {
        if (this.isCooking) return;
        
        // 检查是否选择了火候
        if (!this.currentHeat) {
            this.showErrorWithHint(
                '请先选择火候！',
                '请点击低火/中火/高火按钮选择合适的火候'
            );
            return;
        }
        
        this.isCooking = true;
        this.cookingStartTime = Date.now();
        this.cookingElapsedTime = 0;
        
        const startBtn = document.getElementById('cooking-start-btn');
        const endBtn = document.getElementById('cooking-end-btn');
        
        if (startBtn) startBtn.disabled = true;
        if (endBtn) endBtn.disabled = false;
        
        // 启动计时器
        this.timerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - this.cookingStartTime) / 1000);
            this.cookingElapsedTime = elapsed;
            
            // 更新计时器显示
            const timerMinutes = document.getElementById('cooking-timer-minutes');
            const timerSeconds = document.getElementById('cooking-timer-seconds');
            
            if (timerMinutes) timerMinutes.textContent = Math.floor(elapsed / 60).toString().padStart(2, '0');
            if (timerSeconds) timerSeconds.textContent = (elapsed % 60).toString().padStart(2, '0');
            
            // 更新状态面板
            this.updateCookingStatusPanel();
        }, 1000);
        
        this.showSuccess('烹饪已开始！请注意控制时间和火候。');
    }
    
    // 结束烹饪控制
    endCookingControl() {
        if (!this.isCooking) return;
        
        this.isCooking = false;
        
        // 停止计时器
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        
        const startBtn = document.getElementById('cooking-start-btn');
        const endBtn = document.getElementById('cooking-end-btn');
        
        if (startBtn) startBtn.disabled = true;
        if (endBtn) endBtn.disabled = true;
        
        // 计算评分
        const stepIndex = this.currentStep - 1;
        const step = this.currentRecipe.steps[stepIndex];
        
        // 记录烹饪数据
        const cookingRecord = {
            stepId: this.currentStep,
            selectedHeat: this.currentHeat,
            actualTime: this.cookingElapsedTime,
            idealHeat: step.idealHeat,
            idealTime: step.idealTime,
            heatPenalty: 0,
            timePenalty: 0
        };
        
        // 计算火候扣分
        if (step.idealHeat && this.currentHeat !== step.idealHeat) {
            const heatDiff = this.getHeatDifference(this.currentHeat, step.idealHeat);
            if (heatDiff > step.heatTolerance) {
                cookingRecord.heatPenalty = Math.min(step.maxHeatPenalty, heatDiff * 10);
            }
        }
        
        // 计算时间扣分
        const timeDiff = Math.abs(this.cookingElapsedTime - step.idealTime);
        if (timeDiff > step.timeTolerance) {
            const excessTime = timeDiff - step.timeTolerance;
            cookingRecord.timePenalty = Math.min(step.maxTimePenalty, Math.floor(excessTime / 5) * 2);
        }
        
        this.stepCookingRecords.push(cookingRecord);
        
        // 应用扣分
        if (cookingRecord.heatPenalty > 0) {
            this.subtractScore(cookingRecord.heatPenalty, '火候控制不当');
        }
        
        if (cookingRecord.timePenalty > 0) {
            this.subtractScore(cookingRecord.timePenalty, '时间控制不当');
        }
        
        if (cookingRecord.heatPenalty === 0 && cookingRecord.timePenalty === 0) {
            this.addScore(5, '烹饪控制完美');
        }
        
        // 显示评分结算面板
        this.showCookingScorePanel(cookingRecord, step);
        
        // 更新状态面板
        this.updateCookingStatusPanel();
    }
    
    // 显示烹饪评分结算面板
    showCookingScorePanel(cookingRecord, step) {
        const scorePanel = document.getElementById('cooking-score-panel');
        if (!scorePanel) return;
        
        // 显示评分面板
        scorePanel.style.display = 'block';
        
        // 更新评分明细
        const heatValue = document.getElementById('score-heat-value');
        const timeValue = document.getElementById('score-time-value');
        const perfectValue = document.getElementById('score-perfect-value');
        const stepTotal = document.getElementById('score-step-total');
        
        // 火候扣分
        if (heatValue) {
            if (cookingRecord.heatPenalty > 0) {
                heatValue.textContent = `-${cookingRecord.heatPenalty}`;
                heatValue.className = 'score-value negative';
            } else {
                heatValue.textContent = '0';
                heatValue.className = 'score-value';
            }
        }
        
        // 时间扣分
        if (timeValue) {
            if (cookingRecord.timePenalty > 0) {
                timeValue.textContent = `-${cookingRecord.timePenalty}`;
                timeValue.className = 'score-value negative';
            } else {
                timeValue.textContent = '0';
                timeValue.className = 'score-value';
            }
        }
        
        // 完美控制奖励
        const isPerfect = cookingRecord.heatPenalty === 0 && cookingRecord.timePenalty === 0;
        if (perfectValue) {
            perfectValue.textContent = isPerfect ? '+5' : '+0';
        }
        
        // 本步骤得分（基础分100 + 奖励 - 扣分）
        const stepScore = 100 + (isPerfect ? 5 : 0) - cookingRecord.heatPenalty - cookingRecord.timePenalty;
        if (stepTotal) {
            stepTotal.textContent = stepScore;
        }
        
        // 显示提示信息
        if (isPerfect) {
            this.showSuccess('🎉 烹饪控制完美！火候和时间都恰到好处！');
        } else {
            let errorMsg = '烹饪完成！';
            let hintMsg = '';
            
            if (cookingRecord.heatPenalty > 0) {
                errorMsg += ` 火候扣${cookingRecord.heatPenalty}分。`;
                hintMsg += `理想火候是${this.getHeatName(step.idealHeat)}，你使用了${this.getHeatName(cookingRecord.selectedHeat)}。`;
            }
            
            if (cookingRecord.timePenalty > 0) {
                errorMsg += ` 时间扣${cookingRecord.timePenalty}分。`;
                hintMsg += `理想时间是${step.idealTime}秒，你用了${cookingRecord.actualTime}秒。`;
            }
            
            if (hintMsg) {
                this.showErrorWithHint(errorMsg, hintMsg);
            } else {
                this.showSuccess(errorMsg);
            }
        }
    }
    
    updateToolsDisplay() {
        const toolsDiv = document.querySelector('.tools');
        toolsDiv.innerHTML = '';
        
        if (!this.currentRecipe) {
            return;
        }
        
        this.currentRecipe.requiredTools.forEach(toolId => {
            const tool = this.allTools[toolId];
            if (tool) {
                const toolElement = document.createElement('div');
                toolElement.className = 'tool';
                toolElement.dataset.tool = toolId;
                toolElement.innerHTML = `
                    <div class="tool-icon">${tool.icon}</div>
                    <div class="tool-name">${tool.name}</div>
                `;
                
                toolElement.addEventListener('click', (e) => {
                    this.selectTool(e.currentTarget);
                });
                
                toolsDiv.appendChild(toolElement);
            }
        });
    }
    
    updateRecipePanel() {
        const recipePanel = document.querySelector('.recipe-panel h3');
        const recipeSteps = document.querySelector('.recipe-steps');
        
        if (!this.currentRecipe) {
            return;
        }
        
        if (this.gameMode === 'creative') {
            recipePanel.innerHTML = `🎨 创意模式 - ${this.currentRecipe.name}`;
            
            let possibleDishesHtml = '';
            if (this.currentRecipe.creativeVariants) {
                for (const [key, variant] of Object.entries(this.currentRecipe.creativeVariants)) {
                    possibleDishesHtml += `
                        <div class="dish-option">
                            <span class="dish-icon">${variant.icon}</span>
                            <span class="dish-name">${variant.name}</span>
                        </div>
                    `;
                }
            }
            
            recipeSteps.innerHTML = `
                <div class="creative-hint">
                    <div class="hint-title">💡 操作提示</div>
                    <div class="hint-item">1. 首先用<strong>洗菜池</strong>清洗所有食材</div>
                    <div class="hint-item">2. 然后自由选择操作顺序，不同顺序做出不同菜品！</div>
                    <div class="hint-item">3. 最后用<strong>炉灶</strong>炒熟所有食材</div>
                </div>
                <div class="possible-dishes">
                    <div class="hint-title">🍽️ 可能的菜品</div>
                    ${possibleDishesHtml}
                </div>
            `;
        } else {
            recipePanel.innerHTML = `📋 今日菜谱：${this.currentRecipe.name}`;
            
            let stepsHtml = '';
            this.currentRecipe.steps.forEach((step, index) => {
                stepsHtml += `
                    <div class="step" id="step-${step.id}" data-step="${step.id}">
                        <div class="step-number">${step.id}</div>
                        <div class="step-content">
                            <p class="step-title">${step.title}</p>
                            <p class="step-description">${step.description}</p>
                        </div>
                    </div>
                `;
            });
            
            recipeSteps.innerHTML = stepsHtml;
            
            this.updateRecipeSteps();
        }
    }
    
    selectTool(toolElement) {
        document.querySelectorAll('.tool').forEach(tool => {
            tool.classList.remove('selected');
        });
        
        toolElement.classList.add('selected');
        this.selectedTool = toolElement.dataset.tool;
        
        this.showSuccess('已选择 ' + toolElement.querySelector('.tool-name').textContent);
    }
    
    processIngredient(ingredientElement, tool) {
        const ingredientId = ingredientElement.dataset.ingredientId;
        const ingredient = this.ingredients.find(i => i.id === ingredientId);
        
        if (!ingredient) {
            this.showErrorWithHint('食材不存在！', '请检查食材是否已处理完毕');
            return;
        }
        
        let action = '';
        let success = false;
        let newState = ingredient.state;
        
        if (this.gameMode === 'creative') {
            [success, action, newState] = this.processIngredientCreative(ingredient, tool);
        } else {
            [success, action, newState] = this.processIngredientNormal(ingredient, tool);
        }
        
        if (success) {
            ingredient.state = newState;
            this.playAnimation(ingredient, action);
            
            if (this.gameMode === 'creative') {
                if (action === '切') {
                    this.operationHistory.push(`cut_${ingredientId}`);
                } else if (action === '打') {
                    this.operationHistory.push(`beat_${ingredientId}`);
                }
            }
            
            this.addScore(10, `${action}${ingredient.name}`);
            this.showSuccess(`${action}${ingredient.name}成功！`);
            this.checkStepCompletion();
        }
    }
    
    processIngredientNormal(ingredient, tool) {
        const ingredientId = ingredient.id;
        let action = '';
        let success = false;
        let newState = ingredient.state;
        
        // 顾客模式：检查是否违反顾客要求
        if (this.gameMode === 'customer') {
            // 检查食材是否是顾客不吃的
            if (this.checkCustomerRequirementForIngredient(ingredientId, 'process')) {
                return [false, '', ingredient.state];
            }
            
            // 检查工具是否是顾客不允许使用的
            if (this.checkCustomerRequirementForTool(tool, 'process')) {
                return [false, '', ingredient.state];
            }
        }
        
        if (!this.currentRecipe) {
            this.showErrorWithHint('菜谱未加载！', '请重新开始游戏');
            return [false, '', ingredient.state];
        }
        
        const currentStepIndex = this.currentStep - 1;
        if (currentStepIndex >= this.currentRecipe.steps.length) {
            this.goToScreen('serving');
            return [false, '', ingredient.state];
        }
        
        const step = this.currentRecipe.steps[currentStepIndex];
        const expectedTool = step.tool;
        const toolAction = this.toolActions[expectedTool];
        
        if (tool !== expectedTool) {
            this.showErrorWithHint(
                `这一步应该使用${this.getToolName(expectedTool)}！`,
                `当前步骤：${step.title} → 需要用【${this.getToolName(expectedTool)}】工具`
            );
            this.subtractScore(5, '使用错误工具');
            return [false, '', ingredient.state];
        }
        
        // 检查食材是否应该在这一步处理
        // 优先检查 step.ingredients（自定义菜谱使用这个）
        if (step.ingredients && step.ingredients.length > 0) {
            // 如果步骤明确指定了需要处理的食材，检查当前食材是否在列表中
            if (!step.ingredients.includes(ingredientId)) {
                const expectedIngredients = step.ingredients.map(id => this.getIngredientName(id)).join('、');
                this.showErrorWithHint(
                    `${ingredient.name}不需要在这一步处理！`,
                    `当前步骤：${step.title} → 应该处理【${expectedIngredients}】`
                );
                this.subtractScore(5, '错误操作');
                return [false, '', ingredient.state];
            }
        } else if (step.exclude && step.exclude.includes(ingredientId)) {
            // 旧版本的 exclude 逻辑（向后兼容）
            this.showErrorWithHint(
                `${ingredient.name}不需要在这一步处理！`,
                `当前步骤：${step.title} → ${ingredient.name}应该在其他步骤处理`
            );
            this.subtractScore(5, '错误操作');
            return [false, '', ingredient.state];
        }
        
        const fromStates = Array.isArray(toolAction.fromState) 
            ? toolAction.fromState 
            : [toolAction.fromState];
        
        if (!fromStates.includes(ingredient.state)) {
            if (ingredient.state === toolAction.toState) {
                this.showErrorWithHint(
                    `这个食材已经${toolAction.action}过了！`,
                    `${ingredient.name} 已经处理完毕，请处理其他食材`
                );
                this.subtractScore(3, '重复操作');
            } else {
                this.showErrorWithHint(
                    `请先完成前序步骤！`,
                    `${ingredient.name} 状态不对，需要先完成前序操作`
                );
                this.subtractScore(5, '跳过步骤');
            }
            return [false, '', ingredient.state];
        }
        
        if (step.order) {
            const nextExpectedIngredient = step.order[this.stirFryOrder.length];
            
            if (ingredientId !== nextExpectedIngredient) {
                const nextName = this.getIngredientName(nextExpectedIngredient);
                const orderNames = step.order.map(id => this.getIngredientName(id)).join(' → ');
                
                this.showErrorWithHint(
                    `操作顺序错误！现在不应该${toolAction.action}${ingredient.name}。`,
                    `当前步骤：${step.title} → 正确顺序是【${orderNames}】，现在应该先${toolAction.action}【${nextName}】`
                );
                this.subtractScore(5, '操作顺序错误');
                return [false, '', ingredient.state];
            }
            
            this.stirFryOrder.push(ingredientId);
        }
        
        action = toolAction.action;
        newState = toolAction.toState;
        success = true;
        
        return [success, action, newState];
    }
    
    processIngredientCreative(ingredient, tool) {
        const ingredientId = ingredient.id;
        let action = '';
        let success = false;
        let newState = ingredient.state;
        
        // 顾客模式：检查是否违反顾客要求
        if (this.gameMode === 'customer') {
            // 检查食材是否是顾客不吃的
            if (this.checkCustomerRequirementForIngredient(ingredientId, 'process')) {
                return [false, '', ingredient.state];
            }
            
            // 检查工具是否是顾客不允许使用的
            if (this.checkCustomerRequirementForTool(tool, 'process')) {
                return [false, '', ingredient.state];
            }
        }
        
        if (ingredient.state === 'raw') {
            if (tool === 'sink') {
                action = '清洗';
                newState = 'washed';
                success = true;
            } else {
                this.showErrorWithHint(
                    '食材还没有清洗！',
                    '在创意模式中，也需要先清洗食材才能进行下一步操作'
                );
                this.subtractScore(3, '未清洗食材');
            }
        } else if (ingredient.state === 'washed') {
            if (ingredientId === 'egg') {
                if (tool === 'bowl') {
                    action = '打';
                    newState = 'beaten';
                    success = true;
                } else if (tool === 'cutting_board') {
                    this.showErrorWithHint(
                        '鸡蛋不需要切哦！',
                        '鸡蛋应该用碗来打，或者用炉灶来煎'
                    );
                    this.subtractScore(3, '错误操作');
                } else if (tool === 'stove') {
                    action = '煎';
                    newState = 'cooked';
                    success = true;
                } else {
                    this.showErrorWithHint(
                        '请选择合适的工具处理鸡蛋',
                        '鸡蛋可以用碗打，或者直接用炉灶煎'
                    );
                    this.subtractScore(3, '使用错误工具');
                }
            } else {
                if (tool === 'cutting_board') {
                    action = '切';
                    newState = 'cut';
                    success = true;
                } else if (tool === 'stove') {
                    action = '炒';
                    newState = 'cooked';
                    success = true;
                } else {
                    this.showErrorWithHint(
                        '请选择合适的工具处理蔬菜',
                        '蔬菜可以用砧板切，或者直接用炉灶炒'
                    );
                    this.subtractScore(3, '使用错误工具');
                }
            }
        } else if (ingredient.state === 'cut' || ingredient.state === 'beaten') {
            if (tool === 'stove') {
                action = '炒';
                newState = 'cooked';
                success = true;
            } else {
                this.showErrorWithHint(
                    '处理好的食材应该放入锅中炒熟',
                    '切好的蔬菜和打好的鸡蛋需要用炉灶炒熟'
                );
                this.subtractScore(3, '使用错误工具');
            }
        } else if (ingredient.state === 'cooked') {
            this.showErrorWithHint(
                '这个食材已经炒熟了！',
                ingredient.name + ' 已经处理完毕，可以准备装盘了'
            );
            this.subtractScore(2, '重复操作');
        }
        
        return [success, action, newState];
    }
    
    playAnimation(ingredient, action) {
        const animationArea = document.getElementById('animation-area');
        const workspace = document.getElementById('workspace');
        
        const placeholder = workspace.querySelector('.workspace-placeholder');
        if (placeholder) {
            placeholder.style.display = 'none';
        }
        
        const animElement = document.createElement('div');
        animElement.className = 'animation-element';
        animElement.textContent = ingredient.icon;
        animationArea.appendChild(animElement);
        
        setTimeout(() => {
            animElement.remove();
            if (placeholder) {
                placeholder.style.display = 'block';
            }
        }, 1000);
    }
    
    checkStepCompletion() {
        let stepCompleted = false;
        
        if (this.gameMode === 'creative') {
            stepCompleted = this.ingredients.every(i => i.state === 'cooked');
            
            if (stepCompleted) {
                setTimeout(() => {
                    this.goToScreen('serving');
                }, 1500);
            }
            return;
        }
        
        if (!this.currentRecipe) {
            return;
        }
        
        const currentStepIndex = this.currentStep - 1;
        if (currentStepIndex >= this.currentRecipe.steps.length) {
            this.goToScreen('serving');
            return;
        }
        
        const step = this.currentRecipe.steps[currentStepIndex];
        const toolAction = this.toolActions[step.tool];
        
        // 顾客模式：检查是否需要跳过当前步骤
        if (this.gameMode === 'customer') {
            // 检查当前步骤要求的工具是否被顾客排除
            const toolExcluded = this.customerRequirements.some(req => 
                req.type === 'exclude_tool' && req.tool === step.tool
            );
            
            if (toolExcluded) {
                stepCompleted = true;
            }
        }
        
        if (!stepCompleted) {
            if (step.order) {
                // 最后一步（炒菜）：检查 order 数组
                // 顾客模式：只检查可用的食材
                if (this.gameMode === 'customer') {
                    const availableIngredients = this.ingredients.map(i => i.id);
                    const requiredOrder = step.order.filter(id => availableIngredients.includes(id));
                    stepCompleted = this.stirFryOrder.length >= requiredOrder.length;
                } else {
                    stepCompleted = this.stirFryOrder.length >= step.order.length;
                }
            } else if (step.ingredients && step.ingredients.length > 0) {
                // 自定义菜谱或明确指定了 ingredients 的步骤
                // 只检查 step.ingredients 中指定的食材
                const toProcess = this.ingredients.filter(i => step.ingredients.includes(i.id));
                
                // 顾客模式：如果没有需要处理的食材，自动完成步骤
                if (this.gameMode === 'customer' && toProcess.length === 0) {
                    stepCompleted = true;
                } else {
                    stepCompleted = toProcess.length > 0 && toProcess.every(i => i.state === toolAction.toState);
                }
            } else if (step.actions) {
                // 从 actions 中提取食材ID
                let ingredientIdsFromActions = step.actions
                    .filter(action => typeof action === 'string')
                    .map(action => action.split('_').slice(1).join('_'))
                    .filter(id => this.requiredIngredients.includes(id));
                
                // 顾客模式：排除顾客不吃的食材
                if (this.gameMode === 'customer') {
                    for (const req of this.customerRequirements) {
                        if (req.type === 'exclude_ingredient') {
                            ingredientIdsFromActions = ingredientIdsFromActions.filter(id => id !== req.ingredient);
                        }
                    }
                }
                
                if (ingredientIdsFromActions.length > 0) {
                    const toProcess = this.ingredients.filter(i => ingredientIdsFromActions.includes(i.id));
                    
                    // 顾客模式：如果没有需要处理的食材，自动完成步骤
                    if (this.gameMode === 'customer' && toProcess.length === 0) {
                        stepCompleted = true;
                    } else {
                        stepCompleted = toProcess.length > 0 && toProcess.every(i => i.state === toolAction.toState);
                    }
                } else {
                    // 顾客模式：如果没有需要处理的食材，自动完成步骤
                    if (this.gameMode === 'customer') {
                        stepCompleted = true;
                    } else {
                        stepCompleted = this.ingredients.every(i => i.state === toolAction.toState);
                    }
                }
            } else if (step.exclude) {
                // 旧版本的 exclude 逻辑（向后兼容）
                let toProcess = this.ingredients.filter(i => !step.exclude.includes(i.id));
                
                // 顾客模式：排除顾客不吃的食材
                if (this.gameMode === 'customer') {
                    for (const req of this.customerRequirements) {
                        if (req.type === 'exclude_ingredient') {
                            toProcess = toProcess.filter(i => i.id !== req.ingredient);
                        }
                    }
                }
                
                // 顾客模式：如果没有需要处理的食材，自动完成步骤
                if (this.gameMode === 'customer' && toProcess.length === 0) {
                    stepCompleted = true;
                } else {
                    stepCompleted = toProcess.every(i => i.state === toolAction.toState);
                }
            } else {
                // 默认检查所有食材
                stepCompleted = this.ingredients.every(i => i.state === toolAction.toState);
            }
        }
        
        if (stepCompleted) {
            this.completedSteps.push(this.currentStep);
            this.addScore(15, `完成步骤${this.currentStep}`);
            
            const totalSteps = this.currentRecipe.steps.length;
            
            // 高难模式：检查下一步是否需要烹饪控制
            if (this.isHardMode) {
                // 检查下一步是否需要烹饪控制
                let nextStepNeedsCookingControl = false;
                let nextStepIndex = this.currentStep;
                
                if (nextStepIndex < totalSteps) {
                    const nextStep = this.currentRecipe.steps[nextStepIndex];
                    if (nextStep.idealHeat !== null) {
                        nextStepNeedsCookingControl = true;
                    }
                }
                
                // 如果下一步需要烹饪控制，先进入下一步，然后跳转到烹饪控制场景
                if (nextStepNeedsCookingControl && this.currentStep < totalSteps) {
                    this.currentStep++;
                    this.stirFryOrder = [];
                    this.updateRecipeSteps();
                    
                    // 跳转到烹饪控制场景
                    this.showSuccess(`步骤 ${this.currentStep - 1} 完成！进入烹饪控制界面。`);
                    setTimeout(() => {
                        this.goToScreen('cooking-control');
                    }, 1500);
                    return;
                }
            }
            
            if (this.currentStep >= totalSteps) {
                this.showSuccess(`步骤 ${this.currentStep} 完成！准备装盘上桌！`);
                setTimeout(() => {
                    this.goToScreen('serving');
                }, 1500);
            } else {
                this.currentStep++;
                this.stirFryOrder = [];
                this.updateRecipeSteps();
                
                // 高难模式：检查下一步是否需要烹饪控制
                if (this.isHardMode) {
                    const nextStepIndex = this.currentStep - 1;
                    const nextStep = this.currentRecipe.steps[nextStepIndex];
                    
                    if (nextStep.idealHeat !== null) {
                        // 下一步需要烹饪控制，跳转到烹饪控制场景
                        this.showSuccess(`步骤 ${this.currentStep - 1} 完成！进入烹饪控制界面。`);
                        setTimeout(() => {
                            this.goToScreen('cooking-control');
                        }, 1500);
                        return;
                    }
                }
                
                this.showSuccess(`步骤 ${this.currentStep - 1} 完成！进入下一步：${this.getStepTitle(this.currentStep)}`);
            }
        }
        
        this.updateCookingProgress();
    }
    
    getStepTitle(stepNumber) {
        if (!this.currentRecipe) {
            return '';
        }
        
        const stepIndex = stepNumber - 1;
        if (stepIndex >= 0 && stepIndex < this.currentRecipe.steps.length) {
            return this.currentRecipe.steps[stepIndex].title;
        }
        
        return '';
    }
    
    updateRecipeSteps() {
        document.querySelectorAll('.step').forEach(stepElement => {
            const stepNum = parseInt(stepElement.dataset.step);
            
            stepElement.classList.remove('active', 'completed');
            
            if (this.completedSteps.includes(stepNum)) {
                stepElement.classList.add('completed');
            } else if (stepNum === this.currentStep) {
                stepElement.classList.add('active');
            }
        });
    }
    
    updateCookingProgress() {
        document.getElementById('cooking-progress').textContent = this.completedSteps.length;
    }
    
    setupServingDragDrop() {
        const emptyPlate = document.getElementById('empty-plate');
        const cookedPot = document.getElementById('cooked-pot');
        
        emptyPlate.addEventListener('dragover', (e) => {
            e.preventDefault();
            emptyPlate.classList.add('drag-over');
        });
        
        emptyPlate.addEventListener('dragleave', (e) => {
            e.preventDefault();
            emptyPlate.classList.remove('drag-over');
        });
        
        emptyPlate.addEventListener('drop', (e) => {
            e.preventDefault();
            emptyPlate.classList.remove('drag-over');
            
            const itemType = e.dataTransfer.getData('text/plain');
            
            if (itemType === 'cooked_dish' && !this.dishInPlate) {
                this.transferToPlate();
            } else if (this.dishInPlate) {
                this.showErrorWithHint(
                    '菜已经在盘子里了！',
                    '现在应该把盘子端到餐桌上'
                );
                this.subtractScore(3, '重复操作');
            }
        });
        
        cookedPot.addEventListener('dragstart', (e) => {
            e.target.classList.add('dragging');
            e.dataTransfer.setData('text/plain', 'cooked_dish');
        });
        
        cookedPot.addEventListener('dragend', (e) => {
            e.target.classList.remove('dragging');
        });
        
        const diningTable = document.getElementById('dining-table');
        
        diningTable.addEventListener('dragover', (e) => {
            e.preventDefault();
            diningTable.classList.add('drag-over');
        });
        
        diningTable.addEventListener('dragleave', (e) => {
            e.preventDefault();
            diningTable.classList.remove('drag-over');
        });
        
        diningTable.addEventListener('drop', (e) => {
            e.preventDefault();
            diningTable.classList.remove('drag-over');
            
            const itemType = e.dataTransfer.getData('text/plain');
            
            if (itemType === 'plate_with_dish' && this.dishInPlate && !this.dishServed) {
                this.serveToTable();
            } else if (!this.dishInPlate) {
                this.showErrorWithHint(
                    '请先将菜盛入盘中！',
                    '需要先把锅里的菜倒入盘子，然后再端上餐桌'
                );
                this.subtractScore(5, '跳过步骤');
            } else if (this.dishServed) {
                this.showErrorWithHint(
                    '菜已经端上餐桌了！',
                    '点击"完成上菜"按钮结束游戏'
                );
                this.subtractScore(3, '重复操作');
            }
        });
    }
    
    initServingScene() {
        this.dishInPlate = false;
        this.dishServed = false;
        
        const cookedPot = document.getElementById('cooked-pot');
        const emptyPlate = document.getElementById('empty-plate');
        const diningTable = document.getElementById('dining-table');
        const servedDishes = document.getElementById('served-dishes');
        
        cookedPot.style.display = 'flex';
        cookedPot.classList.add('draggable');
        cookedPot.draggable = true;
        
        const finalDish = this.getFinalDish();
        
        const potIcon = cookedPot.querySelector('.pot-icon');
        if (potIcon) {
            potIcon.textContent = finalDish.icon;
        }
        
        const potLabel = cookedPot.querySelector('.pot-label');
        if (potLabel) {
            potLabel.textContent = finalDish.name;
        }
        
        emptyPlate.style.display = 'flex';
        emptyPlate.innerHTML = `
            <div class="plate-icon">🍽️</div>
            <div class="plate-label">空盘子</div>
        `;
        emptyPlate.classList.remove('draggable');
        emptyPlate.draggable = false;
        
        servedDishes.innerHTML = '';
        document.getElementById('serve-btn').disabled = true;
    }
    
    getFinalDish() {
        if (this.gameMode !== 'creative') {
            if (this.currentRecipe) {
                return {
                    name: this.currentRecipe.name,
                    icon: this.currentRecipe.icon,
                    description: this.currentRecipe.description
                };
            }
            return {
                name: '西红柿炒鸡蛋',
                icon: '🍳',
                description: '经典家常菜'
            };
        }
        
        const history = this.operationHistory;
        
        for (const [key, recipe] of Object.entries(this.recipes)) {
            if (recipe.exclude) {
                const hasExcluded = recipe.exclude.some(ex => history.includes(ex));
                if (hasExcluded) continue;
            }
            
            const hasAllConditions = recipe.conditions.every(cond => {
                const actionKey = `${cond.action}_${cond.ingredient}`;
                if (cond.action === 'beat') {
                    return history.includes('beat_egg');
                }
                return history.includes(actionKey);
            });
            
            if (hasAllConditions) {
                const orderMatch = recipe.requiredOrder.every((step, index) => {
                    const stepIndex = history.indexOf(step);
                    if (index === 0) return stepIndex >= 0;
                    const prevStep = recipe.requiredOrder[index - 1];
                    const prevIndex = history.indexOf(prevStep);
                    return stepIndex > prevIndex;
                });
                
                if (orderMatch) {
                    return recipe;
                }
            }
        }
        
        return {
            name: '创意料理',
            icon: '🍲',
            description: '独一无二的创意菜品'
        };
    }
    
    transferToPlate() {
        this.dishInPlate = true;
        
        const cookedPot = document.getElementById('cooked-pot');
        cookedPot.style.display = 'none';
        
        const finalDish = this.getFinalDish();
        const emptyPlate = document.getElementById('empty-plate');
        emptyPlate.innerHTML = `
            <div class="plate-icon">${finalDish.icon}</div>
            <div class="plate-label">${finalDish.name}</div>
        `;
        emptyPlate.classList.add('draggable');
        emptyPlate.draggable = true;
        
        emptyPlate.addEventListener('dragstart', (e) => {
            e.target.classList.add('dragging');
            e.dataTransfer.setData('text/plain', 'plate_with_dish');
        });
        
        emptyPlate.addEventListener('dragend', (e) => {
            e.target.classList.remove('dragging');
        });
        
        this.addScore(10, '装盘成功');
        this.showSuccess('菜已盛入盘中！现在可以端上餐桌了！');
        this.playServingAnimation('plate');
    }
    
    serveToTable() {
        this.dishServed = true;
        
        const emptyPlate = document.getElementById('empty-plate');
        emptyPlate.style.display = 'none';
        
        const finalDish = this.getFinalDish();
        const servedDishes = document.getElementById('served-dishes');
        const dishElement = document.createElement('div');
        dishElement.className = 'served-dish';
        dishElement.innerHTML = `
            <div class="item-icon">${finalDish.icon}</div>
            <div class="item-name">${finalDish.name}</div>
        `;
        servedDishes.appendChild(dishElement);
        
        document.getElementById('serve-btn').disabled = false;
        
        this.addScore(10, '上菜成功');
        this.showSuccess('菜已端上餐桌！点击"完成上菜"结束游戏！');
        this.playServingAnimation('table');
    }
    
    playServingAnimation(target) {
        const animationArea = target === 'plate' 
            ? document.getElementById('empty-plate')
            : document.getElementById('served-dishes');
        
        const animElement = document.createElement('div');
        animElement.className = 'animation-element';
        animElement.textContent = '🍳';
        animElement.style.position = 'absolute';
        animElement.style.top = '50%';
        animElement.style.left = '50%';
        animElement.style.transform = 'translate(-50%, -50%)';
        
        animationArea.style.position = 'relative';
        animationArea.appendChild(animElement);
        
        setTimeout(() => {
            animElement.remove();
        }, 1000);
    }
    
    showError(message) {
        const errorToast = document.getElementById('error-toast');
        const errorMessage = errorToast.querySelector('.error-message');
        
        errorMessage.textContent = message;
        errorToast.classList.add('show');
        
        setTimeout(() => {
            errorToast.classList.remove('show');
        }, 3000);
    }
    
    showErrorWithHint(errorDetails, correctAction) {
        this.wrongActions++;
        
        const topErrorBar = document.getElementById('top-error-bar');
        const errorDetailsDiv = document.getElementById('error-details');
        const correctActionDiv = document.getElementById('correct-action');
        
        errorDetailsDiv.textContent = '❌ ' + errorDetails;
        correctActionDiv.textContent = '💡 正确做法：' + correctAction;
        
        topErrorBar.classList.add('show');
        
        setTimeout(() => {
            topErrorBar.classList.remove('show');
        }, 4000);
        
        this.showError(errorDetails);
    }
    
    showSuccess(message) {
        const successToast = document.getElementById('success-toast');
        const successMessage = successToast.querySelector('.success-message');
        
        successMessage.textContent = message;
        successToast.classList.add('show');
        
        setTimeout(() => {
            successToast.classList.remove('show');
        }, 2000);
    }
    
    addScore(points, reason) {
        this.correctActions++;
        this.score = Math.min(this.score + points, this.maxScore);
        this.updateScoreDisplay(points, true);
        console.log(`加分 +${points}: ${reason} - 当前分数: ${this.score}`);
    }
    
    subtractScore(points, reason) {
        this.wrongActions++;
        this.score = Math.max(this.score - points, 0);
        this.updateScoreDisplay(points, false);
        console.log(`扣分 -${points}: ${reason} - 当前分数: ${this.score}`);
    }
    
    updateScoreDisplay(points, isPositive) {
        const scoreElement = document.getElementById('score');
        const scoreChangeElement = document.getElementById('score-change');
        
        scoreElement.textContent = this.score;
        
        scoreChangeElement.textContent = isPositive ? `+${points}` : `-${points}`;
        scoreChangeElement.className = 'score-change';
        scoreChangeElement.classList.add(isPositive ? 'positive' : 'negative');
        
        setTimeout(() => {
            scoreChangeElement.textContent = '';
            scoreChangeElement.className = 'score-change';
        }, 1500);
    }
    
    showFinalResults() {
        const finalDish = this.getFinalDish();
        
        document.getElementById('final-score-value').textContent = this.score;
        document.getElementById('final-dish-icon').textContent = finalDish.icon;
        document.getElementById('final-dish-name').textContent = finalDish.name;
        
        let rating = '';
        let summary = '';
        
        // 高难模式特殊评分逻辑
        if (this.isHardMode) {
            if (this.score >= 95) {
                rating = '⭐⭐⭐⭐⭐ 厨艺大师！';
                summary = '完美！你是真正的厨艺大师！火候和时间控制都恰到好处！';
            } else if (this.score >= 85) {
                rating = '⭐⭐⭐⭐ 优秀厨师！';
                summary = '非常棒！火候和时间控制都很出色，只有一些小瑕疵！';
            } else if (this.score >= 70) {
                rating = '⭐⭐⭐ 熟练厨师';
                summary = '做得不错！火候和时间控制基本合格，继续努力！';
            } else if (this.score >= 50) {
                rating = '⭐⭐ 初级厨师';
                summary = '还需要多加练习！火候和时间控制需要改进。';
            } else {
                rating = '⭐ 新手厨师';
                summary = '别灰心！多练习火候和时间控制，下次会更好！';
            }
        } else {
            if (this.score >= 90) {
                rating = '⭐⭐⭐ 完美！';
                summary = '太棒了！你是一个出色的厨师！所有操作都完美无瑕！';
            } else if (this.score >= 70) {
                rating = '⭐⭐ 优秀！';
                summary = '做得很好！虽然有一些小失误，但整体表现出色！';
            } else if (this.score >= 50) {
                rating = '⭐ 良好';
                summary = '还不错！多加练习会做得更好！';
            } else {
                rating = '💪 继续努力';
                summary = '别灰心！多看看菜谱，下次一定能做得更好！';
            }
        }
        
        document.getElementById('score-rating').textContent = rating;
        
        const gameSummary = document.getElementById('game-summary');
        
        let summaryHtml = `<p>${summary}</p>`;
        summaryHtml += `<p style="margin-top: 10px; font-size: 0.9rem; color: #15803d;">
            📊 统计：正确操作 ${this.correctActions} 次 | 错误操作 ${this.wrongActions} 次
        </p>`;
        summaryHtml += `<p style="margin-top: 5px; font-size: 0.9rem; color: #15803d;">
            🍽️ 菜品：${finalDish.name} - ${finalDish.description}
        </p>`;
        
        // 高难模式添加详细统计
        if (this.isHardMode && this.stepCookingRecords.length > 0) {
            summaryHtml += `<div style="margin-top: 15px; padding: 10px; background: #f0fdf4; border-radius: 8px;">
                <h4 style="margin-bottom: 10px; color: #166534;">🔥 高难模式烹饪统计</h4>`;
            
            let totalHeatPenalty = 0;
            let totalTimePenalty = 0;
            let perfectSteps = 0;
            
            this.stepCookingRecords.forEach(record => {
                totalHeatPenalty += record.heatPenalty;
                totalTimePenalty += record.timePenalty;
                
                if (record.heatPenalty === 0 && record.timePenalty === 0) {
                    perfectSteps++;
                }
                
                const stepTitle = this.getStepTitle(record.stepId) || `步骤${record.stepId}`;
                const heatStatus = record.heatPenalty > 0 
                    ? `❌ 偏差（扣${record.heatPenalty}分）` 
                    : '✅ 完美';
                const timeStatus = record.timePenalty > 0 
                    ? `❌ 偏差（扣${record.timePenalty}分）` 
                    : '✅ 完美';
                
                summaryHtml += `<div style="margin-bottom: 8px; padding: 8px; background: white; border-radius: 5px;">
                    <strong>${stepTitle}</strong><br>
                    <span style="font-size: 0.85rem; color: #4a5568;">
                        火候：${heatStatus} | 时间：${timeStatus}
                    </span>
                </div>`;
            });
            
            const totalSteps = this.stepCookingRecords.length;
            summaryHtml += `<div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #bbf7d0;">
                <span style="font-weight: bold; color: #166534;">
                    完美步骤：${perfectSteps}/${totalSteps} | 
                    火候扣分总计：${totalHeatPenalty} | 
                    时间扣分总计：${totalTimePenalty}
                </span>
            </div></div>`;
        }
        
        gameSummary.innerHTML = summaryHtml;
    }
    
    // 顾客模式相关方法
    initCustomerMode() {
        // 随机选择顾客
        this.currentCustomer = this.customers[Math.floor(Math.random() * this.customers.length)];
        
        // 随机选择菜谱
        this.selectRandomRecipe();
        
        // 生成顾客要求
        this.generateCustomerRequirements();
        
        // 更新界面
        this.updateCustomerOrderScreen();
        
        // 切换到顾客点菜界面
        this.goToScreen('customer-order');
    }
    
    generateCustomerRequirements() {
        this.customerRequirements = [];
        
        if (!this.currentRecipe) return;
        
        // 随机生成1-3个要求
        const numRequirements = Math.floor(Math.random() * 3) + 1;
        const availableTypes = [...this.requirementTypes];
        
        for (let i = 0; i < numRequirements && availableTypes.length > 0; i++) {
            const randomIndex = Math.floor(Math.random() * availableTypes.length);
            const requirementType = availableTypes[randomIndex];
            
            const requirement = requirementType.generate(this.currentRecipe);
            
            if (requirement) {
                // 检查是否与已有要求冲突
                const hasConflict = this.customerRequirements.some(req => {
                    if (requirement.type === 'exclude_ingredient' && req.type === 'exclude_ingredient') {
                        return requirement.ingredient === req.ingredient;
                    }
                    if (requirement.type === 'exclude_tool' && req.type === 'exclude_tool') {
                        return requirement.tool === req.tool;
                    }
                    if (requirement.type === 'must_use_tool' && req.type === 'must_use_tool') {
                        return requirement.tool === req.tool;
                    }
                    if (requirement.type === 'exclude_tool' && req.type === 'must_use_tool') {
                        return requirement.tool === req.tool;
                    }
                    if (requirement.type === 'must_use_tool' && req.type === 'exclude_tool') {
                        return requirement.tool === req.tool;
                    }
                    return false;
                });
                
                if (!hasConflict) {
                    this.customerRequirements.push(requirement);
                }
            }
            
            availableTypes.splice(randomIndex, 1);
        }
        
        // 如果没有可用的要求类型，也没有关系，顾客可以没有特殊要求
        // 这样游戏体验会更流畅，不会出现无法生成要求的情况
    }
    
    updateCustomerOrderScreen() {
        if (!this.currentCustomer || !this.currentRecipe) return;
        
        // 更新顾客信息
        document.getElementById('customer-avatar').textContent = this.currentCustomer.avatar;
        document.getElementById('customer-name').textContent = this.currentCustomer.name;
        
        // 更新菜品信息
        document.getElementById('ordered-dish-icon').textContent = this.currentRecipe.icon;
        document.getElementById('ordered-dish-name').textContent = this.currentRecipe.name;
        
        // 更新顾客要求
        const requirementsDiv = document.getElementById('customer-requirements');
        requirementsDiv.innerHTML = '';
        
        this.customerRequirements.forEach((req, index) => {
            const reqElement = document.createElement('div');
            reqElement.className = 'requirement-item';
            
            let icon = '📋';
            if (req.type === 'exclude_ingredient') icon = '🚫';
            else if (req.type === 'must_use_tool') icon = '✅';
            else if (req.type === 'exclude_tool') icon = '❌';
            else if (req.type === 'special_taste') icon = '👅';
            
            reqElement.innerHTML = `
                <span class="req-icon">${icon}</span>
                <span class="req-text">${req.text}</span>
            `;
            
            requirementsDiv.appendChild(reqElement);
        });
    }
    
    // 检查顾客要求
    checkCustomerRequirementForIngredient(ingredientId, action) {
        if (this.gameMode !== 'customer') return false;
        
        for (const req of this.customerRequirements) {
            if (req.type === 'exclude_ingredient') {
                if (req.check(action, ingredientId)) {
                    this.failGame(`你使用了顾客不吃的食材：${this.getIngredientName(ingredientId)}`);
                    return true;
                }
            }
        }
        
        return false;
    }
    
    checkCustomerRequirementForTool(toolId, action) {
        if (this.gameMode !== 'customer') return false;
        
        for (const req of this.customerRequirements) {
            if (req.type === 'exclude_tool') {
                if (req.check(action, toolId)) {
                    this.failGame(`你使用了顾客不允许使用的工具：${this.getToolName(toolId)}`);
                    return true;
                }
            } else if (req.type === 'must_use_tool') {
                if (req.check(action, toolId)) {
                    req.used = true;
                }
            }
        }
        
        return false;
    }
    
    // 检查必须使用的工具是否都使用了
    checkMustUseRequirements() {
        const unmet = [];
        
        for (const req of this.customerRequirements) {
            if (req.type === 'must_use_tool' && !req.used) {
                unmet.push(req.text);
            }
        }
        
        return unmet;
    }
    
    // 游戏失败
    failGame(reason) {
        // 更新失败界面
        document.getElementById('fail-reason-text').textContent = reason;
        document.getElementById('fail-score-value').textContent = this.score;
        
        // 更新失败总结
        const failSummary = document.getElementById('fail-summary');
        failSummary.innerHTML = `
            <p>顾客对你的菜品不满意，请下次注意满足顾客的要求！</p>
            <p style="margin-top: 10px; font-size: 0.9rem; color: #991b1b;">
                📊 统计：正确操作 ${this.correctActions} 次 | 错误操作 ${this.wrongActions} 次
            </p>
        `;
        
        // 切换到失败界面
        this.goToScreen('fail');
    }
    
    // 重写initSupermarketItems以支持顾客模式
    initSupermarketItems() {
        const shelves = document.getElementById('shelves');
        shelves.innerHTML = '';
        
        if (!this.currentRecipe) {
            this.selectRandomRecipe();
        }
        
        const items = [];
        
        // 添加菜谱必需的食材（顾客模式下排除顾客不吃的）
        let requiredIngredients = [...this.currentRecipe.requiredIngredients];
        
        // 顾客模式：排除顾客不吃的食材
        if (this.gameMode === 'customer') {
            for (const req of this.customerRequirements) {
                if (req.type === 'exclude_ingredient') {
                    requiredIngredients = requiredIngredients.filter(id => id !== req.ingredient);
                }
            }
        }
        
        requiredIngredients.forEach(ingredientId => {
            const ingredient = this.allIngredients[ingredientId];
            if (ingredient) {
                items.push({
                    id: ingredientId,
                    name: ingredient.name,
                    icon: ingredient.icon,
                    isRequired: true
                });
            }
        });
        
        // 添加干扰食材（从distractorIngredients中选择，且不是必需食材）
        this.distractorIngredients.forEach(ingredientId => {
            if (!this.currentRecipe.requiredIngredients.includes(ingredientId)) {
                const ingredient = this.allIngredients[ingredientId];
                if (ingredient) {
                    items.push({
                        id: ingredientId,
                        name: ingredient.name,
                        icon: ingredient.icon,
                        isRequired: false
                    });
                }
            }
        });
        
        // 随机打乱顺序
        items.sort(() => Math.random() - 0.5);
        
        items.forEach(item => {
            const itemElement = document.createElement('div');
            itemElement.className = 'item draggable';
            itemElement.draggable = true;
            itemElement.dataset.itemId = item.id;
            itemElement.dataset.isRequired = item.isRequired;
            itemElement.innerHTML = `
                <div class="item-icon">${item.icon}</div>
                <div class="item-name">${item.name}</div>
            `;
            
            itemElement.addEventListener('dragstart', (e) => {
                e.target.classList.add('dragging');
                e.dataTransfer.setData('text/plain', item.id);
            });
            
            itemElement.addEventListener('dragend', (e) => {
                e.target.classList.remove('dragging');
            });
            
            shelves.appendChild(itemElement);
        });
    }
    
    // 重写updateToolsDisplay以支持顾客模式
    updateToolsDisplay() {
        const toolsDiv = document.querySelector('.tools');
        toolsDiv.innerHTML = '';
        
        if (!this.currentRecipe) {
            return;
        }
        
        let requiredTools = [...this.currentRecipe.requiredTools];
        
        // 顾客模式：排除顾客不允许使用的工具
        if (this.gameMode === 'customer') {
            for (const req of this.customerRequirements) {
                if (req.type === 'exclude_tool') {
                    requiredTools = requiredTools.filter(id => id !== req.tool);
                }
            }
        }
        
        requiredTools.forEach(toolId => {
            const tool = this.allTools[toolId];
            if (tool) {
                const toolElement = document.createElement('div');
                toolElement.className = 'tool';
                toolElement.dataset.tool = toolId;
                toolElement.innerHTML = `
                    <div class="tool-icon">${tool.icon}</div>
                    <div class="tool-name">${tool.name}</div>
                `;
                
                toolElement.addEventListener('click', (e) => {
                    this.selectTool(e.currentTarget);
                });
                
                toolsDiv.appendChild(toolElement);
            }
        });
    }
    
    // 重写updateShoppingProgress以支持顾客模式
    updateShoppingProgress() {
        // 顾客模式下，排除顾客不吃的食材
        let requiredIngredients = [...this.requiredIngredients];
        
        if (this.gameMode === 'customer') {
            for (const req of this.customerRequirements) {
                if (req.type === 'exclude_ingredient') {
                    requiredIngredients = requiredIngredients.filter(id => id !== req.ingredient);
                }
            }
        }
        
        const purchasedRequired = this.purchasedItems.filter(item => 
            requiredIngredients.includes(item)
        ).length;
        
        document.getElementById('purchased-count').textContent = purchasedRequired;
        
        const shoppingList = document.getElementById('shopping-list');
        let listHtml = '需要购买：';
        
        requiredIngredients.forEach((ingredient, index) => {
            const ingredientName = this.getIngredientName(ingredient);
            const isPurchased = this.purchasedItems.includes(ingredient);
            
            if (index > 0) {
                listHtml += '、';
            }
            
            if (isPurchased) {
                listHtml += `<span class="highlight" style="text-decoration: line-through; color: #22c55e;">${ingredientName}</span>`;
            } else {
                listHtml += `<span class="highlight">${ingredientName}</span>`;
            }
        });
        
        // 顾客模式下显示顾客不吃的食材
        if (this.gameMode === 'customer') {
            for (const req of this.customerRequirements) {
                if (req.type === 'exclude_ingredient') {
                    listHtml += ` <span style="color: #ef4444; text-decoration: line-through;">(不吃${this.getIngredientName(req.ingredient)})</span>`;
                }
            }
        }
        
        shoppingList.innerHTML = listHtml;
    }
    
    // 重写canCheckout以支持顾客模式
    canCheckout() {
        // 顾客模式下，排除顾客不吃的食材
        let requiredIngredients = [...this.requiredIngredients];
        
        if (this.gameMode === 'customer') {
            for (const req of this.customerRequirements) {
                if (req.type === 'exclude_ingredient') {
                    requiredIngredients = requiredIngredients.filter(id => id !== req.ingredient);
                }
            }
        }
        
        const purchasedRequired = this.purchasedItems.filter(item => 
            requiredIngredients.includes(item)
        ).length;
        
        return purchasedRequired >= requiredIngredients.length;
    }
    
    // 重写initKitchenScene以支持顾客模式
    initKitchenScene() {
        this.ingredients = [];
        const ingredientsDiv = document.getElementById('ingredients');
        ingredientsDiv.innerHTML = '';
        
        // 顾客模式下，排除顾客不吃的食材
        let purchasedIngredients = [...this.purchasedItems];
        
        if (this.gameMode === 'customer') {
            for (const req of this.customerRequirements) {
                if (req.type === 'exclude_ingredient') {
                    purchasedIngredients = purchasedIngredients.filter(id => id !== req.ingredient);
                }
            }
        }
        
        purchasedIngredients.forEach(ingredientId => {
            const ingredientName = this.getIngredientName(ingredientId);
            const ingredientIcon = this.getIngredientIcon(ingredientId);
            
            const ingredient = {
                id: ingredientId,
                name: ingredientName,
                icon: ingredientIcon,
                state: 'raw'
            };
            
            this.ingredients.push(ingredient);
            
            const ingredientElement = document.createElement('div');
            ingredientElement.className = 'item draggable ingredient-item';
            ingredientElement.draggable = true;
            ingredientElement.dataset.ingredientId = ingredientId;
            ingredientElement.innerHTML = `
                <div class="item-icon">${ingredientIcon}</div>
                <div class="item-name">${ingredientName}</div>
            `;
            
            ingredientElement.addEventListener('dragstart', (e) => {
                e.target.classList.add('dragging');
                e.dataTransfer.setData('text/plain', ingredientId);
            });
            
            ingredientElement.addEventListener('dragend', (e) => {
                e.target.classList.remove('dragging');
            });
            
            ingredientsDiv.appendChild(ingredientElement);
        });
        
        // 根据当前菜谱动态显示厨具
        this.updateToolsDisplay();
        
        this.currentStep = 1;
        this.completedSteps = [];
        this.operationHistory = [];
        this.stirFryOrder = [];
        
        this.updateRecipePanel();
        
        this.selectedTool = null;
        document.querySelectorAll('.tool').forEach(tool => {
            tool.classList.remove('selected');
        });
    }
    
    resetGame() {
        this.currentScreen = 'start';
        this.purchasedItems = [];
        this.ingredients = [];
        this.currentStep = 0;
        this.selectedTool = null;
        this.completedSteps = [];
        this.dishInPlate = false;
        this.dishServed = false;
        
        this.score = 100;
        this.correctActions = 0;
        this.wrongActions = 0;
        this.operationHistory = [];
        this.stirFryOrder = [];
        
        this.currentRecipe = null;
        this.requiredIngredients = [];
        this.recipes = {};
        
        // 重置顾客模式相关
        this.currentCustomer = null;
        this.customerRequirements = [];
        
        // 重置高难模式相关
        this.isHardMode = false;
        this.currentHeat = null;
        this.isCooking = false;
        this.cookingStartTime = 0;
        this.cookingElapsedTime = 0;
        this.stepCookingRecords = [];
        
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        
        document.getElementById('score').textContent = this.score;
        
        const cartItems = document.getElementById('cart-items');
        cartItems.innerHTML = '';
        
        document.querySelectorAll('.step').forEach(stepElement => {
            stepElement.classList.remove('active', 'completed');
        });
        
        document.getElementById('cooking-progress').textContent = '0';
        
        document.querySelectorAll('.tool').forEach(tool => {
            tool.classList.remove('selected');
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new CookingGame();
});
