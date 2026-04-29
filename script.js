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
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.setupDragAndDrop();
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
        // 初始化超市物品
        this.initSupermarketItems();
        
        // 购物篮拖放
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
        
        // 厨房工作台拖放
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
                this.showError('请先选择一个厨房工具！');
            }
        });
        
        // 装盘场景拖放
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
            this.showError('⚠️ 这个物品已经在购物篮里了！');
            return;
        }
        
        // 如果是非必需食材，显示错误提示
        if (!isRequired) {
            this.showError('❌ 选错了！"' + itemName + '"不是今天需要的食材！\n今天需要购买：西红柿、鸡蛋、生菜');
            return;
        }
        
        // 添加到购物篮
        this.purchasedItems.push(itemId);
        
        // 从货架移除
        itemElement.remove();
        
        // 显示在购物篮中（带删除按钮）
        const cartItems = document.getElementById('cart-items');
        const cartItem = document.createElement('div');
        cartItem.className = 'cart-item';
        cartItem.dataset.itemId = itemId;
        
        // 创建带删除按钮的结构
        cartItem.innerHTML = `
            <div class="cart-item-content">
                ${itemHtml}
            </div>
            <button class="remove-btn" title="点击移除" data-item-id="${itemId}">✕</button>
        `;
        
        // 添加删除按钮事件
        const removeBtn = cartItem.querySelector('.remove-btn');
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation(); // 阻止冒泡
            this.removeFromCart(itemId, cartItem, itemHtml);
        });
        
        cartItems.appendChild(cartItem);
        
        // 更新进度
        this.updateShoppingProgress();
        
        // 显示成功提示
        this.showSuccess('✅ 已将 ' + itemName + ' 放入购物篮！\n💡 点击物品旁的 ✕ 按钮可移除');
        
        // 检查是否可以结账
        this.updateCheckoutButton();
    }
    
    removeFromCart(itemId, cartItem, itemHtml) {
        // 从已购列表移除
        const index = this.purchasedItems.indexOf(itemId);
        if (index > -1) {
            this.purchasedItems.splice(index, 1);
        }
        
        // 从购物篮UI移除
        cartItem.remove();
        
        // 重新添加到货架
        const shelves = document.getElementById('shelves');
        const itemElement = document.createElement('div');
        itemElement.className = 'item draggable';
        itemElement.draggable = true;
        itemElement.dataset.itemId = itemId;
        
        // 判断是否是必需食材
        const isRequired = this.requiredIngredients.includes(itemId);
        itemElement.dataset.isRequired = isRequired;
        itemElement.innerHTML = itemHtml;
        
        // 重新添加拖拽事件
        itemElement.addEventListener('dragstart', (e) => {
            e.target.classList.add('dragging');
            e.dataTransfer.setData('text/plain', itemId);
        });
        
        itemElement.addEventListener('dragend', (e) => {
            e.target.classList.remove('dragging');
        });
        
        shelves.appendChild(itemElement);
        
        // 更新进度
        this.updateShoppingProgress();
        
        // 更新结账按钮状态
        this.updateCheckoutButton();
        
        // 显示提示
        const itemName = itemElement.querySelector('.item-name').textContent;
        this.showSuccess('🔄 已将 ' + itemName + ' 放回货架，可以重新选择了！');
    }
    
    updateShoppingProgress() {
        const purchasedRequired = this.purchasedItems.filter(item => 
            this.requiredIngredients.includes(item)
        ).length;
        
        document.getElementById('purchased-count').textContent = purchasedRequired;
        
        // 更新购物清单高亮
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
        // 隐藏当前屏幕
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });
        
        // 显示新屏幕
        const targetScreen = document.getElementById(screenName + '-screen');
        if (targetScreen) {
            targetScreen.classList.add('active');
            this.currentScreen = screenName;
        }
        
        // 初始化厨房场景
        if (screenName === 'kitchen') {
            this.initKitchenScene();
        }
        
        // 初始化装盘场景
        if (screenName === 'serving') {
            this.initServingScene();
        }
    }
    
    initKitchenScene() {
        // 初始化食材
        this.ingredients = [];
        const ingredientsDiv = document.getElementById('ingredients');
        ingredientsDiv.innerHTML = '';
        
        // 只添加必需的食材
        this.requiredIngredients.forEach(ingredientId => {
            const icons = { tomato: '🍅', egg: '🥚', lettuce: '🥬' };
            const names = { tomato: '西红柿', egg: '鸡蛋', lettuce: '生菜' };
            
            const ingredient = {
                id: ingredientId,
                name: names[ingredientId],
                icon: icons[ingredientId],
                state: 'raw' // raw, washed, cut, cooked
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
        
        // 重置步骤
        this.currentStep = 1;
        this.completedSteps = [];
        this.updateRecipeSteps();
        
        // 重置工具选择
        this.selectedTool = null;
        document.querySelectorAll('.tool').forEach(tool => {
            tool.classList.remove('selected');
        });
    }
    
    selectTool(toolElement) {
        // 取消之前的选择
        document.querySelectorAll('.tool').forEach(tool => {
            tool.classList.remove('selected');
        });
        
        // 选中新工具
        toolElement.classList.add('selected');
        this.selectedTool = toolElement.dataset.tool;
        
        this.showSuccess('已选择 ' + toolElement.querySelector('.tool-name').textContent);
    }
    
    processIngredient(ingredientElement, tool) {
        const ingredientId = ingredientElement.dataset.ingredientId;
        const ingredient = this.ingredients.find(i => i.id === ingredientId);
        
        if (!ingredient) {
            this.showError('食材不存在！');
            return;
        }
        
        let action = '';
        let success = false;
        let newState = ingredient.state;
        
        // 根据当前步骤和工具验证操作
        switch (this.currentStep) {
            case 1: // 准备食材 - 洗菜
                if (tool === 'sink' && ingredient.state === 'raw') {
                    if (ingredientId === 'tomato' || ingredientId === 'lettuce') {
                        action = '清洗';
                        newState = 'washed';
                        success = true;
                    } else if (ingredientId === 'egg') {
                        action = '清洗';
                        newState = 'washed';
                        success = true;
                    }
                } else if (tool !== 'sink') {
                    this.showError('这一步应该使用洗菜池来清洗食材！');
                    return;
                } else if (ingredient.state !== 'raw') {
                    this.showError('这个食材已经清洗过了！');
                    return;
                }
                break;
                
            case 2: // 切菜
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
                        this.showError('鸡蛋不需要切哦！');
                        return;
                    }
                } else if (tool !== 'cutting_board') {
                    this.showError('这一步应该使用砧板和刀来切菜！');
                    return;
                } else if (ingredient.state !== 'washed') {
                    this.showError('请先清洗食材！');
                    return;
                }
                break;
                
            case 3: // 打鸡蛋
                if (tool === 'bowl' && ingredient.state === 'washed') {
                    if (ingredientId === 'egg') {
                        action = '打';
                        newState = 'beaten';
                        success = true;
                    } else {
                        this.showError('这一步应该打鸡蛋！');
                        return;
                    }
                } else if (tool !== 'bowl') {
                    this.showError('这一步应该使用碗来打鸡蛋！');
                    return;
                } else if (ingredient.state !== 'washed') {
                    this.showError('请先清洗鸡蛋！');
                    return;
                }
                break;
                
            case 4: // 炒菜
                if (tool === 'stove') {
                    if (ingredient.state === 'cut' || ingredient.state === 'beaten') {
                        action = '炒';
                        newState = 'cooked';
                        success = true;
                    } else {
                        this.showError('这个食材还没有准备好炒制！');
                        return;
                    }
                } else if (tool !== 'stove') {
                    this.showError('这一步应该使用炉灶和锅来炒菜！');
                    return;
                }
                break;
                
            case 5: // 装盘
                this.goToScreen('serving');
                return;
                
            default:
                this.showError('未知的步骤！');
                return;
        }
        
        if (success) {
            ingredient.state = newState;
            this.playAnimation(ingredient, action);
            this.showSuccess(`${action}${ingredient.name}成功！`);
            
            // 检查步骤是否完成
            this.checkStepCompletion();
        }
    }
    
    playAnimation(ingredient, action) {
        const animationArea = document.getElementById('animation-area');
        const workspace = document.getElementById('workspace');
        
        // 清空工作台占位符
        const placeholder = workspace.querySelector('.workspace-placeholder');
        if (placeholder) {
            placeholder.style.display = 'none';
        }
        
        // 创建动画元素
        const animElement = document.createElement('div');
        animElement.className = 'animation-element';
        animElement.textContent = ingredient.icon;
        animationArea.appendChild(animElement);
        
        // 动画结束后移除
        setTimeout(() => {
            animElement.remove();
            if (placeholder) {
                placeholder.style.display = 'block';
            }
        }, 1000);
    }
    
    checkStepCompletion() {
        let stepCompleted = false;
        
        switch (this.currentStep) {
            case 1: // 所有食材都已清洗
                stepCompleted = this.ingredients.every(i => i.state !== 'raw');
                break;
                
            case 2: // 西红柿和生菜已切
                const toCut = this.ingredients.filter(i => i.id === 'tomato' || i.id === 'lettuce');
                stepCompleted = toCut.every(i => i.state === 'cut');
                break;
                
            case 3: // 鸡蛋已打
                const egg = this.ingredients.find(i => i.id === 'egg');
                stepCompleted = egg && egg.state === 'beaten';
                break;
                
            case 4: // 所有食材已炒
                stepCompleted = this.ingredients.every(i => i.state === 'cooked');
                break;
        }
        
        if (stepCompleted) {
            this.completedSteps.push(this.currentStep);
            
            if (this.currentStep < 5) {
                this.currentStep++;
                this.updateRecipeSteps();
                this.showSuccess(`步骤 ${this.currentStep - 1} 完成！进入下一步：${this.getStepTitle(this.currentStep)}`);
            } else {
                // 所有步骤完成
                setTimeout(() => {
                    this.goToScreen('serving');
                }, 1500);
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
        // 锅拖到盘子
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
                this.showError('菜已经在盘子里了！');
            }
        });
        
        cookedPot.addEventListener('dragstart', (e) => {
            e.target.classList.add('dragging');
            e.dataTransfer.setData('text/plain', 'cooked_dish');
        });
        
        cookedPot.addEventListener('dragend', (e) => {
            e.target.classList.remove('dragging');
        });
        
        // 盘子拖到餐桌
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
                this.showError('请先将菜盛入盘中！');
            } else if (this.dishServed) {
                this.showError('菜已经端上餐桌了！');
            }
        });
    }
    
    initServingScene() {
        this.dishInPlate = false;
        this.dishServed = false;
        
        // 重置UI
        const cookedPot = document.getElementById('cooked-pot');
        const emptyPlate = document.getElementById('empty-plate');
        const diningTable = document.getElementById('dining-table');
        const servedDishes = document.getElementById('served-dishes');
        
        // 重置锅
        cookedPot.style.display = 'flex';
        cookedPot.classList.add('draggable');
        cookedPot.draggable = true;
        
        // 重置盘子
        emptyPlate.innerHTML = `
            <div class="plate-icon">🍽️</div>
            <div class="plate-label">空盘子</div>
        `;
        emptyPlate.classList.remove('draggable');
        emptyPlate.draggable = false;
        
        // 重置餐桌
        servedDishes.innerHTML = '';
        
        // 重置按钮
        document.getElementById('serve-btn').disabled = true;
    }
    
    transferToPlate() {
        this.dishInPlate = true;
        
        // 隐藏锅
        const cookedPot = document.getElementById('cooked-pot');
        cookedPot.style.display = 'none';
        
        // 更新盘子
        const emptyPlate = document.getElementById('empty-plate');
        emptyPlate.innerHTML = `
            <div class="plate-icon">🍳</div>
            <div class="plate-label">西红柿炒鸡蛋</div>
        `;
        emptyPlate.classList.add('draggable');
        emptyPlate.draggable = true;
        
        // 添加拖放事件
        emptyPlate.addEventListener('dragstart', (e) => {
            e.target.classList.add('dragging');
            e.dataTransfer.setData('text/plain', 'plate_with_dish');
        });
        
        emptyPlate.addEventListener('dragend', (e) => {
            e.target.classList.remove('dragging');
        });
        
        this.showSuccess('菜已盛入盘中！现在可以端上餐桌了！');
        
        // 播放动画
        this.playServingAnimation('plate');
    }
    
    serveToTable() {
        this.dishServed = true;
        
        // 隐藏盘子
        const emptyPlate = document.getElementById('empty-plate');
        emptyPlate.style.display = 'none';
        
        // 显示在餐桌上
        const servedDishes = document.getElementById('served-dishes');
        const dishElement = document.createElement('div');
        dishElement.className = 'served-dish';
        dishElement.innerHTML = `
            <div class="item-icon">🍳</div>
            <div class="item-name">西红柿炒鸡蛋</div>
        `;
        servedDishes.appendChild(dishElement);
        
        // 启用完成按钮
        document.getElementById('serve-btn').disabled = false;
        
        this.showSuccess('菜已端上餐桌！点击"完成上菜"结束游戏！');
        
        // 播放动画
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
    
    showSuccess(message) {
        const successToast = document.getElementById('success-toast');
        const successMessage = successToast.querySelector('.success-message');
        
        successMessage.textContent = message;
        successToast.classList.add('show');
        
        setTimeout(() => {
            successToast.classList.remove('show');
        }, 2000);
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
        
        // 重置超市场景
        const shelves = document.getElementById('shelves');
        shelves.innerHTML = '';
        this.initSupermarketItems();
        
        const cartItems = document.getElementById('cart-items');
        cartItems.innerHTML = '';
        
        this.updateShoppingProgress();
        this.updateCheckoutButton();
        
        // 重置厨房场景
        document.querySelectorAll('.step').forEach(stepElement => {
            stepElement.classList.remove('active', 'completed');
        });
        
        document.getElementById('cooking-progress').textContent = '0';
        
        // 重置工具选择
        document.querySelectorAll('.tool').forEach(tool => {
            tool.classList.remove('selected');
        });
    }
}

// 初始化游戏
document.addEventListener('DOMContentLoaded', () => {
    new CookingGame();
});
