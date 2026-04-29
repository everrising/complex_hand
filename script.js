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
        
        this.requiredIngredients = ['tomato', 'egg', 'lettuce'];
        
        // 评分系统
        this.score = 100;
        this.maxScore = 100;
        this.correctActions = 0;
        this.wrongActions = 0;
        
        // 游戏模式
        this.gameMode = 'normal'; // normal, creative
        
        // 创意模式 - 操作历史
        this.operationHistory = [];
        
        // 创意模式 - 菜谱定义
        this.recipes = {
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
        };
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.setupDragAndDrop();
        this.setupModeSelection();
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
        this.showSuccess(`已选择${mode === 'normal' ? '经典模式' : '创意模式'}`);
    }
    
    setupEventListeners() {
        // 开始按钮
        document.getElementById('start-btn').addEventListener('click', () => {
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
                this.goToScreen('finish');
            }
        });
        
        // 重新开始按钮
        document.getElementById('restart-btn').addEventListener('click', () => {
            this.resetGame();
            this.goToScreen('start');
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
        const items = [
            { id: 'tomato', name: '西红柿', icon: '🍅', isRequired: true },
            { id: 'egg', name: '鸡蛋', icon: '🥚', isRequired: true },
            { id: 'lettuce', name: '生菜', icon: '🥬', isRequired: true },
            { id: 'apple', name: '苹果', icon: '🍎', isRequired: false },
            { id: 'banana', name: '香蕉', icon: '🍌', isRequired: false },
            { id: 'carrot', name: '胡萝卜', icon: '🥕', isRequired: false },
            { id: 'potato', name: '土豆', icon: '🥔', isRequired: false },
            { id: 'onion', name: '洋葱', icon: '🧅', isRequired: false }
        ];
        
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
            this.showErrorWithHint(
                '选错了！"' + itemName + '"不是今天需要的食材！',
                '今天需要购买：西红柿、鸡蛋、生菜（这三种是制作西红柿炒鸡蛋必需的食材）'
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
            const names = { tomato: '西红柿', egg: '鸡蛋', lettuce: '生菜' };
            const isPurchased = this.purchasedItems.includes(ingredient);
            
            if (index > 0) {
                listHtml += '、';
            }
            
            if (isPurchased) {
                listHtml += `<span class="highlight" style="text-decoration: line-through; color: #22c55e;">${names[ingredient]}</span>`;
            } else {
                listHtml += `<span class="highlight">${names[ingredient]}</span>`;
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
        
        if (screenName === 'kitchen') {
            this.initKitchenScene();
        }
        
        if (screenName === 'serving') {
            this.initServingScene();
        }
        
        if (screenName === 'finish') {
            this.showFinalResults();
        }
    }
    
    initKitchenScene() {
        this.ingredients = [];
        const ingredientsDiv = document.getElementById('ingredients');
        ingredientsDiv.innerHTML = '';
        
        this.requiredIngredients.forEach(ingredientId => {
            const icons = { tomato: '🍅', egg: '🥚', lettuce: '🥬' };
            const names = { tomato: '西红柿', egg: '鸡蛋', lettuce: '生菜' };
            
            const ingredient = {
                id: ingredientId,
                name: names[ingredientId],
                icon: icons[ingredientId],
                state: 'raw'
            };
            
            this.ingredients.push(ingredient);
            
            const ingredientElement = document.createElement('div');
            ingredientElement.className = 'item draggable ingredient-item';
            ingredientElement.draggable = true;
            ingredientElement.dataset.ingredientId = ingredientId;
            ingredientElement.innerHTML = `
                <div class="item-icon">${icons[ingredientId]}</div>
                <div class="item-name">${names[ingredientId]}</div>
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
    
    updateRecipePanel() {
        const recipePanel = document.querySelector('.recipe-panel h3');
        const recipeSteps = document.querySelector('.recipe-steps');
        
        if (this.gameMode === 'creative') {
            recipePanel.innerHTML = '🎨 创意模式 - 自由发挥';
            
            recipeSteps.innerHTML = `
                <div class="creative-hint">
                    <div class="hint-title">💡 操作提示</div>
                    <div class="hint-item">1. 首先用<strong>洗菜池</strong>清洗所有食材</div>
                    <div class="hint-item">2. 然后自由选择操作顺序，不同顺序做出不同菜品！</div>
                    <div class="hint-item">3. 最后用<strong>炉灶</strong>炒熟所有食材</div>
                </div>
                <div class="possible-dishes">
                    <div class="hint-title">🍽️ 可能的菜品</div>
                    <div class="dish-option">
                        <span class="dish-icon">🍳</span>
                        <span class="dish-name">西红柿炒鸡蛋</span>
                        <span class="dish-hint">（切菜→打鸡蛋）</span>
                    </div>
                    <div class="dish-option">
                        <span class="dish-icon">🥞</span>
                        <span class="dish-name">蛋包饭</span>
                        <span class="dish-hint">（打鸡蛋→切菜）</span>
                    </div>
                    <div class="dish-option">
                        <span class="dish-icon">🍳</span>
                        <span class="dish-name">煎鸡蛋</span>
                        <span class="dish-hint">（只打鸡蛋）</span>
                    </div>
                    <div class="dish-option">
                        <span class="dish-icon">🥗</span>
                        <span class="dish-name">蔬菜沙拉</span>
                        <span class="dish-hint">（只切蔬菜）</span>
                    </div>
                </div>
            `;
        } else {
            recipePanel.innerHTML = '📋 今日菜谱：西红柿炒鸡蛋';
            
            recipeSteps.innerHTML = `
                <div class="step" id="step-1" data-step="1">
                    <div class="step-number">1</div>
                    <div class="step-content">
                        <p class="step-title">准备食材</p>
                        <p class="step-description">将所有食材（西红柿、鸡蛋、生菜）清洗干净</p>
                    </div>
                </div>
                <div class="step" id="step-2" data-step="2">
                    <div class="step-number">2</div>
                    <div class="step-content">
                        <p class="step-title">切菜</p>
                        <p class="step-description">将西红柿和生菜切成小块（鸡蛋不需要切）</p>
                    </div>
                </div>
                <div class="step" id="step-3" data-step="3">
                    <div class="step-number">3</div>
                    <div class="step-content">
                        <p class="step-title">打鸡蛋</p>
                        <p class="step-description">将鸡蛋打入碗中并搅拌均匀</p>
                    </div>
                </div>
                <div class="step" id="step-4" data-step="4">
                    <div class="step-number">4</div>
                    <div class="step-content">
                        <p class="step-title">炒菜</p>
                        <p class="step-description">按顺序放入锅中炒熟：<strong>西红柿 → 生菜 → 鸡蛋</strong></p>
                    </div>
                </div>
            `;
            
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
        
        switch (this.currentStep) {
            case 1:
                if (tool === 'sink' && ingredient.state === 'raw') {
                    if (ingredientId === 'tomato' || ingredientId === 'lettuce' || ingredientId === 'egg') {
                        action = '清洗';
                        newState = 'washed';
                        success = true;
                    }
                } else if (tool !== 'sink') {
                    this.showErrorWithHint(
                        '这一步应该使用洗菜池来清洗食材！',
                        '当前步骤：准备食材 → 需要用【洗菜池】工具清洗所有食材'
                    );
                    this.subtractScore(5, '使用错误工具');
                } else if (ingredient.state !== 'raw') {
                    this.showErrorWithHint(
                        '这个食材已经清洗过了！',
                        ingredient.name + ' 已经是干净的了，请处理其他食材'
                    );
                    this.subtractScore(3, '重复操作');
                }
                break;
                
            case 2:
                if (tool === 'cutting_board' && ingredient.state === 'washed') {
                    if (ingredientId === 'tomato') {
                        action = '切';
                        newState = 'cut';
                        success = true;
                    } else if (ingredientId === 'lettuce') {
                        action = '切';
                        newState = 'cut';
                        success = true;
                    } else {
                        this.showErrorWithHint(
                            '鸡蛋不需要切哦！',
                            '鸡蛋应该在【步骤3：打鸡蛋】中使用碗来处理'
                        );
                        this.subtractScore(5, '错误操作');
                    }
                } else if (tool !== 'cutting_board') {
                    this.showErrorWithHint(
                        '这一步应该使用砧板和刀来切菜！',
                        '当前步骤：切菜 → 需要用【砧板+刀】工具切西红柿和生菜'
                    );
                    this.subtractScore(5, '使用错误工具');
                } else if (ingredient.state !== 'washed') {
                    this.showErrorWithHint(
                        '请先清洗食材！',
                        ingredient.name + ' 还没有清洗，先用洗菜池清洗一下吧'
                    );
                    this.subtractScore(5, '跳过步骤');
                }
                break;
                
            case 3:
                if (tool === 'bowl' && ingredient.state === 'washed') {
                    if (ingredientId === 'egg') {
                        action = '打';
                        newState = 'beaten';
                        success = true;
                    } else {
                        this.showErrorWithHint(
                            '这一步应该打鸡蛋！',
                            '当前步骤：打鸡蛋 → 只有鸡蛋需要用碗来处理'
                        );
                        this.subtractScore(5, '错误操作');
                    }
                } else if (tool !== 'bowl') {
                    this.showErrorWithHint(
                        '这一步应该使用碗来打鸡蛋！',
                        '当前步骤：打鸡蛋 → 需要用【碗】工具来打鸡蛋'
                    );
                    this.subtractScore(5, '使用错误工具');
                } else if (ingredient.state !== 'washed') {
                    this.showErrorWithHint(
                        '请先清洗鸡蛋！',
                        '鸡蛋还没有清洗，先用洗菜池清洗一下吧'
                    );
                    this.subtractScore(5, '跳过步骤');
                }
                break;
                
            case 4:
                if (tool === 'stove') {
                    if (ingredient.state === 'cut' || ingredient.state === 'beaten') {
                        const correctOrder = ['tomato', 'lettuce', 'egg'];
                        const nextExpectedIngredient = correctOrder[this.stirFryOrder.length];
                        
                        if (ingredientId === nextExpectedIngredient) {
                            action = '炒';
                            newState = 'cooked';
                            success = true;
                            this.stirFryOrder.push(ingredientId);
                        } else {
                            const nextIngredientNames = {
                                'tomato': '西红柿',
                                'lettuce': '生菜',
                                'egg': '鸡蛋'
                            };
                            const nextName = nextIngredientNames[nextExpectedIngredient];
                            
                            this.showErrorWithHint(
                                `炒菜顺序错误！现在不应该炒${ingredient.name}。`,
                                `当前步骤：炒菜 → 正确顺序是【西红柿 → 生菜 → 鸡蛋】，现在应该先炒【${nextName}】`
                            );
                            this.subtractScore(5, '炒菜顺序错误');
                        }
                    } else {
                        this.showErrorWithHint(
                            '这个食材还没有准备好炒制！',
                            ingredient.name + ' 还没有处理好，需要先清洗、切/打后才能炒'
                        );
                        this.subtractScore(5, '食材未准备好');
                    }
                } else if (tool !== 'stove') {
                    this.showErrorWithHint(
                        '这一步应该使用炉灶和锅来炒菜！',
                        '当前步骤：炒菜 → 需要用【炉灶+锅】工具来炒熟所有食材'
                    );
                    this.subtractScore(5, '使用错误工具');
                }
                break;
                
            case 5:
                this.goToScreen('serving');
                return [false, '', ingredient.state];
                
            default:
                this.showErrorWithHint('未知的步骤！', '请检查游戏进度');
                return [false, '', ingredient.state];
        }
        
        return [success, action, newState];
    }
    
    processIngredientCreative(ingredient, tool) {
        const ingredientId = ingredient.id;
        let action = '';
        let success = false;
        let newState = ingredient.state;
        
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
        
        switch (this.currentStep) {
            case 1:
                stepCompleted = this.ingredients.every(i => i.state !== 'raw');
                break;
                
            case 2:
                const toCut = this.ingredients.filter(i => i.id === 'tomato' || i.id === 'lettuce');
                stepCompleted = toCut.every(i => i.state === 'cut');
                break;
                
            case 3:
                const egg = this.ingredients.find(i => i.id === 'egg');
                stepCompleted = egg && egg.state === 'beaten';
                break;
                
            case 4:
                stepCompleted = this.ingredients.every(i => i.state === 'cooked');
                break;
        }
        
        if (stepCompleted) {
            this.completedSteps.push(this.currentStep);
            this.addScore(15, `完成步骤${this.currentStep}`);
            
            if (this.currentStep === 4) {
                this.showSuccess(`步骤 4 完成！准备装盘上桌！`);
                setTimeout(() => {
                    this.goToScreen('serving');
                }, 1500);
            } else if (this.currentStep < 4) {
                this.currentStep++;
                this.updateRecipeSteps();
                this.showSuccess(`步骤 ${this.currentStep - 1} 完成！进入下一步：${this.getStepTitle(this.currentStep)}`);
            }
        }
        
        this.updateCookingProgress();
    }
    
    getStepTitle(stepNumber) {
        const titles = {
            1: '准备食材',
            2: '切菜',
            3: '打鸡蛋',
            4: '炒菜',
            5: '出锅装盘'
        };
        return titles[stepNumber] || '';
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
        
        document.getElementById('score-rating').textContent = rating;
        
        const gameSummary = document.getElementById('game-summary');
        gameSummary.innerHTML = `
            <p>${summary}</p>
            <p style="margin-top: 10px; font-size: 0.9rem; color: #15803d;">
                📊 统计：正确操作 ${this.correctActions} 次 | 错误操作 ${this.wrongActions} 次
            </p>
            <p style="margin-top: 5px; font-size: 0.9rem; color: #15803d;">
                🍽️ 菜品：${finalDish.name} - ${finalDish.description}
            </p>
        `;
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
        
        document.getElementById('score').textContent = this.score;
        
        const shelves = document.getElementById('shelves');
        shelves.innerHTML = '';
        this.initSupermarketItems();
        
        const cartItems = document.getElementById('cart-items');
        cartItems.innerHTML = '';
        
        this.updateShoppingProgress();
        this.updateCheckoutButton();
        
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
